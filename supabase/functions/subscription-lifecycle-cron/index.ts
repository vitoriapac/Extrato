/**
 * Supabase Edge Function: subscription-lifecycle-cron
 *
 * Job diário para:
 * - Lembretes de vencimento PIX (D-7, D-1), recuperação pós-vencimento (D+2) e convite Mensal -> Anual
 * - Alertas de cartão `past_due`
 * - Boas-vindas ao cadastro (até 48 h depois de criado o perfil)
 * - PIX gerado no checkout e não pago (1 h a 26 h depois do pedido)
 * - Acompanhamento (opção ligada por padrão): primeira sessão D+2, revisões acumuladas, marcos de horas e sequência
 * - Boas-vindas D+0, avisos D-2/D-1 e devolução pós-expiração D+7 do teste grátis
 * - Resumo semanal às segundas-feiras e nudges de retenção (7d inativo, 30d da prova)
 */

import { sendOpsAlert, serveWithAlerts } from '../_shared/ops-alert.ts';
import { createClient } from '../_shared/supabase.ts';
import { sendTransactionalEmail } from '../_shared/resend-mailer.ts';
import { renderBrandedEmailHtml } from '../_shared/email-layout.ts';
import { fetchAll } from '../_shared/fetch-all.ts';
import {
  buildFirstSessionNudgeEmail,
  buildMilestoneEmail,
  buildReviewsDueEmail,
  highestMilestone,
  HOUR_MILESTONES,
  STREAK_MILESTONES,
  buildMonthlyToAnnualNudgeEmail,
  buildPixExpiredRecoveryEmail,
  buildPixExpiringEmail,
  buildPixPendingEmail,
  buildRetentionEmail,
  buildSignupWelcomeEmail,
  buildTrialEndingEmail,
  buildTrialExpiredEmail,
  buildTrialWelcomeEmail,
  buildWeeklyDigest,
  retentionNudges,
} from '../_shared/weekly-digest.ts';

/** Mesma tolerância de has_active_pro (banco) e resolveEntitlements (app). */
const GRACE_DAYS = 3;
const DAY_MS = 86_400_000;

function formatDatePtBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
}

serveWithAlerts('subscription-lifecycle-cron', async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const now = new Date();
  const nowMs = now.getTime();
  // PIX vencido fica pro/active para sempre: só quem vence a partir de D-4 recebe e-mail aqui
  // (recuperação vai até D+3), então a lista não cresce com todo mundo que já pagou um dia.
  const recentEndIso = new Date(nowMs - 4 * DAY_MS).toISOString();
  const profiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, plan_tier, subscription_status, payment_method, subscription_period_end, card_last4')
      .eq('plan_tier', 'pro')
      .or(`subscription_status.eq.past_due,and(subscription_status.eq.active,subscription_period_end.gte.${recentEndIso})`)
      .order('id')
      .range(from, to)
  );

  // email_logs guarda a chave: um aviso enviado não sai de novo (o Idempotency-Key do Resend dura só 24 h).
  const alreadySent = async (key: string): Promise<boolean> => {
    const { data } = await adminClient
      .from('email_logs')
      .select('id')
      .eq('idempotency_key', key)
      .neq('status', 'failed')
      .limit(1);
    return Boolean(data && data.length > 0);
  };

  let sentCount = 0;
  let failedCount = 0;

  for (const profile of profiles) {
    if (!profile.email) continue;

    if (profile.subscription_status === 'past_due') {
      const episode = String(profile.subscription_period_end ?? '').slice(0, 10);
      const pastDueKey = `past-due-${profile.id}-${episode}`;
      if (!profile.subscription_period_end || (await alreadySent(pastDueKey))) continue;
      const graceEndBr = formatDatePtBr(
        new Date(Date.parse(profile.subscription_period_end) + GRACE_DAYS * DAY_MS).toISOString()
      );
      const subject = `Ação necessária: não foi possível renovar seu cartão${profile.card_last4 ? ` (final ${profile.card_last4})` : ''}`;
      const text = `Olá, ${profile.display_name || 'Estudante'}. A renovação do seu cartão foi recusada. Seu acesso Pro continua até ${graceEndBr} para você regularizar o pagamento em https://extratoestudos.com.br/app?conta=1.`;
      const html = renderBrandedEmailHtml({
        eyebrow: 'Regularize sua assinatura',
        title: 'Falha na renovação do cartão',
        paragraphs: [
          `Olá, ${profile.display_name || 'Estudante'}.`,
          `A renovação do seu cartão${profile.card_last4 ? ` (final ${profile.card_last4})` : ''} foi recusada.`,
          `Seu acesso Pro continua liberado até ${graceEndBr} para você atualizar o pagamento sem perder a sincronização.`,
        ],
        ctaLabel: 'Abrir Minha conta',
        ctaUrl: 'https://extratoestudos.com.br/app?conta=1',
      });
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject,
        text,
        html,
        idempotencyKey: pastDueKey,
        templateId: 'card_payment_failed_past_due',
        userId: profile.id,
        adminClient,
      });
      if (result.ok) sentCount++;
      else failedCount++;
      continue;
    }

    if ((profile.payment_method ?? 'pix') === 'pix' && profile.subscription_period_end) {
      const endMs = Date.parse(profile.subscription_period_end);
      const diffDays = Math.ceil((endMs - nowMs) / DAY_MS);
      const periodIsoDay = String(profile.subscription_period_end).slice(0, 10);
      const periodBr = formatDatePtBr(profile.subscription_period_end);

      // Descobre o último plano pago do usuário para deep-link e convite Mensal -> Anual.
      const { data: paidOrders } = await adminClient
        .from('billing_orders')
        .select('plan_id')
        .eq('user_id', profile.id)
        .eq('status', 'PAID')
        .order('paid_at', { ascending: false })
        .limit(5);

      const latestPlanId = paidOrders?.[0]?.plan_id;
      const latestPlan =
        latestPlanId === 'pro_monthly'
          ? 'monthly'
          : latestPlanId === 'pro_semiannual'
            ? 'semiannual'
            : 'annual';
      const monthlyCount = (paidOrders || []).filter(o => o.plan_id === 'pro_monthly').length;

      const pixKey = `pix-expiring-${profile.id}-${diffDays}d-${periodIsoDay}`;
      if ((diffDays === 7 || diffDays === 1) && !(await alreadySent(pixKey))) {
        const msg = buildPixExpiringEmail(profile.display_name, diffDays, periodBr, latestPlan);
        const result = await sendTransactionalEmail({
          apiKey: resendApiKey,
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: pixKey,
          templateId: 'pix_expiring_reminder',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
        else failedCount++;
      }

      // Recuperação D+2 para PIX vencido há 1..3 dias.
      const daysOverdue = Math.floor((nowMs - endMs) / DAY_MS);
      const recoveryKey = `pix-expired-recovery-${profile.id}-${periodIsoDay}`;
      if (daysOverdue >= 1 && daysOverdue <= 3 && !(await alreadySent(recoveryKey))) {
        const msg = buildPixExpiredRecoveryEmail(profile.display_name, periodBr, latestPlan);
        const result = await sendTransactionalEmail({
          apiKey: resendApiKey,
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: recoveryKey,
          templateId: 'pix_expired_recovery',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
        else failedCount++;
      }

      // Convite Mensal -> Anual para quem já renovou >= 2 vezes no mensal e ainda está ativo.
      const quarterKey = `monthly-to-annual-${profile.id}-${now.getUTCFullYear()}Q${Math.floor(now.getUTCMonth() / 3) + 1}`;
      if (
        latestPlan === 'monthly' &&
        monthlyCount >= 2 &&
        diffDays > 7 &&
        !(await alreadySent(quarterKey))
      ) {
        const msg = buildMonthlyToAnnualNudgeEmail(profile.display_name);
        const result = await sendTransactionalEmail({
          apiKey: resendApiKey,
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: quarterKey,
          templateId: 'monthly_to_annual_nudge',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
        else failedCount++;
      }
    }
  }

  // Teste grátis: quem já venceu volta ao Free e recebe resumo pós-teste (D+7).
  const { data: expiredTrials } = await adminClient
    .from('profiles')
    .update({ plan_tier: 'free', subscription_status: 'inactive', updated_at: now.toISOString() })
    .eq('subscription_status', 'trialing')
    .lt('subscription_period_end', now.toISOString())
    .select('id, email, display_name, email_verified');

  for (const profile of expiredTrials || []) {
    if (!profile.email || !profile.email_verified) continue;
    const expiredKey = `trial-expired-${profile.id}`;
    if (await alreadySent(expiredKey)) continue;
    const msg = buildTrialExpiredEmail(profile.display_name);
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: expiredKey,
      templateId: 'pro_trial_expired',
      userId: profile.id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  }

  // Testes ativos: boas-vindas D+0 e avisos D-2/D-1.
  const trialProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, subscription_period_end, trial_used_at')
      .eq('subscription_status', 'trialing')
      .eq('email_verified', true)
      .gte('subscription_period_end', now.toISOString())
      .order('id')
      .range(from, to)
  );

  for (const profile of trialProfiles) {
    if (!profile.email || !profile.subscription_period_end) continue;
    const endBr = formatDatePtBr(profile.subscription_period_end);

    if (profile.trial_used_at) {
      const hoursSinceStart = (nowMs - Date.parse(profile.trial_used_at)) / 3_600_000;
      const welcomeKey = `trial-welcome-${profile.id}`;
      if (hoursSinceStart >= 0 && hoursSinceStart <= 36 && !(await alreadySent(welcomeKey))) {
        const welcome = buildTrialWelcomeEmail(profile.display_name, endBr);
        const result = await sendTransactionalEmail({
          apiKey: resendApiKey,
          to: profile.email,
          subject: welcome.subject,
          text: welcome.text,
          html: welcome.html,
          idempotencyKey: welcomeKey,
          templateId: 'pro_trial_welcome',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
        else failedCount++;
      }
    }

    const diffDays = Math.ceil((Date.parse(profile.subscription_period_end) - nowMs) / DAY_MS);
    const trialKey = `trial-ending-${profile.id}-${diffDays}d`;
    if ((diffDays !== 2 && diffDays !== 1) || (await alreadySent(trialKey))) continue;
    const msg = buildTrialEndingEmail(profile.display_name, diffDays, endBr);
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: trialKey,
      templateId: 'pro_trial_ending',
      userId: profile.id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  }

  // PIX gerado e não pago: pedidos de 1 h a 26 h atrás (o cron é diário); um e-mail por pessoa.
  const pendingPix = await fetchAll((from, to) =>
    adminClient
      .from('billing_orders')
      .select('id, user_id, plan_id, amount_cents, checkout_url, created_at')
      .eq('status', 'PENDING')
      .eq('payment_method', 'pix')
      .gte('created_at', new Date(nowMs - 26 * 3_600_000).toISOString())
      .lte('created_at', new Date(nowMs - 3_600_000).toISOString())
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
  );
  const pixPendingUsers = new Set<string>();
  for (const order of pendingPix) {
    if (!order.user_id || pixPendingUsers.has(order.user_id)) continue;
    pixPendingUsers.add(order.user_id);
    const { data: profile } = await adminClient
      .from('profiles')
      .select('email, display_name, email_verified, plan_tier, subscription_period_end')
      .eq('id', order.user_id)
      .maybeSingle();
    if (!profile?.email || !profile.email_verified) continue;
    // Já é Pro com dias pagos (pagou outro pedido): nada a cobrar.
    if (profile.plan_tier === 'pro' && profile.subscription_period_end && Date.parse(profile.subscription_period_end) > nowMs) continue;
    const pixKey = `pix-pending-${order.id}`;
    if (await alreadySent(pixKey)) continue;
    const msg = buildPixPendingEmail({
      displayName: profile.display_name,
      planId: order.plan_id,
      amountCents: order.amount_cents,
      checkoutUrl: order.checkout_url,
    });
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: pixKey,
      templateId: 'pix_pending_recovery',
      userId: order.user_id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  }

  // Boas-vindas ao cadastro: janela de 48 h cobre o intervalo diário do cron; a chave impede repetição.
  const signupProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name')
      .eq('email_verified', true)
      .gte('created_at', new Date(nowMs - 2 * DAY_MS).toISOString())
      .order('id')
      .range(from, to)
  );

  for (const profile of signupProfiles) {
    const welcomeKey = `signup-welcome-${profile.id}`;
    if (!profile.email || (await alreadySent(welcomeKey))) continue;
    const msg = buildSignupWelcomeEmail(profile.display_name);
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: welcomeKey,
      templateId: 'welcome_onboarding',
      userId: profile.id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  }

  // E-mails de acompanhamento: ligados por padrão (engagement_emails_opt_in), retrato vem do app.
  const sendEngagement = async (
    profile: { id: string; email: string },
    key: string,
    templateId: string,
    msg: { subject: string; text: string; html: string }
  ) => {
    if (await alreadySent(key)) return;
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: key,
      templateId,
      userId: profile.id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  };

  // Primeira sessão: D+2 do cadastro, se o retrato não mostra nenhuma sessão.
  const activationProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, study_snapshot')
      .eq('email_verified', true)
      .eq('engagement_emails_opt_in', true)
      .gte('created_at', new Date(nowMs - 3 * DAY_MS).toISOString())
      .lt('created_at', new Date(nowMs - 2 * DAY_MS).toISOString())
      .order('id')
      .range(from, to)
  );
  for (const profile of activationProfiles) {
    const snapshot = (profile.study_snapshot ?? {}) as Record<string, unknown>;
    if (!profile.email || Number(snapshot.sessionsCountAllTime) > 0) continue;
    await sendEngagement(profile, `first-session-d2-${profile.id}`, 'first_session_nudge', buildFirstSessionNudgeEmail(profile.display_name));
  }

  // Revisões acumuladas e marcos: só com retrato recente (até 14 dias).
  const todayIsoBr = new Date(nowMs - 3 * 3_600_000).toISOString().slice(0, 10);
  const snapshotProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, study_snapshot, study_snapshot_at')
      .eq('email_verified', true)
      .eq('engagement_emails_opt_in', true)
      .gte('study_snapshot_at', new Date(nowMs - 14 * DAY_MS).toISOString())
      .order('id')
      .range(from, to)
  );
  for (const profile of snapshotProfiles) {
    if (!profile.email) continue;
    const snapshot = (profile.study_snapshot ?? {}) as Record<string, unknown>;
    const lastStudyOn = typeof snapshot.lastStudyOn === 'string' ? snapshot.lastStudyOn : '';
    const daysSinceStudy = lastStudyOn ? Math.round((Date.parse(todayIsoBr) - Date.parse(lastStudyOn)) / DAY_MS) : null;
    const snapshotAgeDays = (nowMs - Date.parse(profile.study_snapshot_at)) / DAY_MS;

    // Revisões: 10 ou mais vencidas e sem estudar há 3 dias; no máximo um a cada 14 dias.
    const dueReviews = Number(snapshot.dueReviewsCount) || 0;
    if (dueReviews >= 10 && daysSinceStudy !== null && daysSinceStudy >= 3) {
      await sendEngagement(
        profile,
        `reviews-due-${profile.id}-${Math.floor(nowMs / (14 * DAY_MS))}`,
        'reviews_due',
        buildReviewsDueEmail(profile.display_name, dueReviews)
      );
    }

    // Marcos: só com retrato de até 2 dias (acabou de alcançar); o maior marco, uma vez cada.
    if (snapshotAgeDays > 2) continue;
    const hours = highestMilestone((Number(snapshot.totalMinutesAllTime) || 0) / 60, HOUR_MILESTONES);
    const streak = highestMilestone(Number(snapshot.streakDays) || 0, STREAK_MILESTONES);
    if (hours !== null && !(await alreadySent(`milestone-hours-${profile.id}-${hours}`))) {
      await sendEngagement(
        profile,
        `milestone-hours-${profile.id}-${hours}`,
        'milestone_hours',
        buildMilestoneEmail(profile.display_name, { kind: 'hours', value: hours })
      );
    } else if (streak !== null && lastStudyOn && daysSinceStudy !== null && daysSinceStudy <= 1) {
      // A chave leva o início da sequência: uma sequência nova pode ganhar o marco de novo.
      const streakStart = new Date(Date.parse(lastStudyOn) - (Number(snapshot.streakDays) - 1) * DAY_MS)
        .toISOString()
        .slice(0, 10);
      await sendEngagement(
        profile,
        `milestone-streak-${profile.id}-${streak}-${streakStart}`,
        'milestone_streak',
        buildMilestoneEmail(profile.display_name, { kind: 'streak', value: streak })
      );
    }
  }

  // Resumo semanal: os totais vêm do próprio app (set_weekly_digest); resumo velho não sai.
  const todayBr = new Date(nowMs - 3 * 3_600_000);
  if (todayBr.getUTCDay() === 1) {
    const sendDate = todayBr.toISOString().slice(0, 10);
    const digestProfiles = await fetchAll((from, to) =>
      adminClient
        .from('profiles')
        .select('id, email, display_name, weekly_digest_summary')
        .eq('weekly_digest_opt_in', true)
        .eq('email_verified', true)
        .gte('weekly_digest_summary_at', new Date(nowMs - 8 * DAY_MS).toISOString())
        .order('id')
        .range(from, to)
    );

    for (const profile of digestProfiles) {
      const summary = profile.weekly_digest_summary as Record<string, unknown> | null;
      const digestKey = `weekly-digest-${profile.id}-${sendDate}`;
      if (!profile.email || !summary || (await alreadySent(digestKey))) continue;
      const msg = buildWeeklyDigest(profile.display_name, summary);
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        idempotencyKey: digestKey,
        templateId: 'weekly_study_digest',
        userId: profile.id,
        adminClient,
      });
      if (result.ok) sentCount++;
      else failedCount++;
    }
  }

  // Retenção: as datas vêm do app (set_weekly_digest); só quem ligou o resumo e confirmou o e-mail.
  const todayIso = todayBr.toISOString().slice(0, 10);
  const retentionProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, weekly_digest_summary')
      .eq('weekly_digest_opt_in', true)
      .eq('email_verified', true)
      .not('weekly_digest_summary', 'is', null)
      .order('id')
      .range(from, to)
  );

  for (const profile of retentionProfiles) {
    const summary = profile.weekly_digest_summary as Record<string, unknown> | null;
    if (!profile.email || !summary) continue;
    for (const nudge of retentionNudges(profile.id, summary, todayIso)) {
      if (await alreadySent(nudge.key)) continue;
      const msg = buildRetentionEmail(profile.display_name, nudge);
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        idempotencyKey: nudge.key,
        templateId: nudge.kind === 'inactive_7d' ? 'reactivation_7d' : 'exam_30d',
        userId: profile.id,
        adminClient,
      });
      if (result.ok) sentCount++;
      else failedCount++;
    }
  }

  if (failedCount > 0) {
    await sendOpsAlert(
      'subscription-lifecycle-cron',
      502,
      `${failedCount} e-mail(s) não saíram pelo Resend (veja email_logs com status failed).`
    );
  }
  return Response.json({ ok: true, sentCount, failedCount });
});

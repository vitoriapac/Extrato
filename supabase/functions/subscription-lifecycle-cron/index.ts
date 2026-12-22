/**
 * Supabase Edge Function: subscription-lifecycle-cron
 *
 * Job diário para:
 * - Lembretes de vencimento PIX (de D-7 a D-2 e D-1), recuperação pós-vencimento (D+2) e convite Mensal -> Anual
 * - Alertas de cartão `past_due`
 * - PIX gerado no checkout e não pago (1 h a 26 h depois do pedido)
 * - Acompanhamento (opção ligada por padrão, com link de descadastro): retomada 7 dias, 30 dias para a prova,
 *   revisões acumuladas, marcos de horas e sequência (boas-vindas e primeira sessão saem na hora: account-email)
 * - Boas-vindas D+0, avisos D-2/D-1 e devolução pós-expiração D+7 do teste grátis
 * - Lembrete diário de revisões (Pro, opcional), a partir da agenda de contagens enviada pelo app
 * - Resumo semanal às segundas-feiras (terça só para quem a segunda não alcançou)
 *
 * Cada bloco enfileira seus e-mails e os envia em lotes, do mais urgente ao menos urgente.
 */

import { sendOpsAlert, serveWithAlerts } from '../_shared/ops-alert.ts';
import { createClient } from '../_shared/supabase.ts';
import { pixReminderStage, sendEmailBatches, type QueuedEmail } from '../_shared/email-batch.ts';
import { renderBrandedEmailHtml } from '../_shared/email-layout.ts';
import { fetchAll } from '../_shared/fetch-all.ts';
import { buildUnsubscribeLinks } from '../_shared/unsubscribe.ts';
import {
  buildDailyReviewsEmail,
  buildMilestoneEmail,
  dueReviewsUpTo,
  buildReviewsDueEmail,
  highestMilestone,
  HOUR_MILESTONES,
  STREAK_MILESTONES,
  buildMonthlyToAnnualNudgeEmail,
  buildPixExpiredRecoveryEmail,
  buildPixExpiringEmail,
  buildPixPendingEmail,
  buildRetentionEmail,
  buildTrialEndingEmail,
  buildTrialExpiredEmail,
  buildTrialWelcomeEmail,
  buildWeeklyDigest,
  retentionNudges,
} from '../_shared/weekly-digest.ts';

/** Mesma tolerância de has_active_pro (banco) e resolveEntitlements (app). */
const GRACE_DAYS = 3;
const DAY_MS = 86_400_000;
const BATCH_CHUNK_SIZE = 200;

async function inChunks<T>(
  items: string[],
  size: number,
  fn: (chunk: string[]) => Promise<T[]>
): Promise<T[]> {
  const unique = Array.from(new Set(items.filter(Boolean)));
  const out: T[] = [];
  for (let i = 0; i < unique.length; i += size) {
    const rows = await fn(unique.slice(i, i + size));
    out.push(...rows);
  }
  return out;
}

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

  // Escolha entre dois marcos é feita em lote (sentHourMilestoneKeys); nos demais, o lote confere a chave.

  // Pré-carrega pedidos pagos dos assinantes PIX elegíveis em lote (evita N+1).
  const pixProfileIds = profiles
    .filter(
      p =>
        Boolean(p.email) &&
        p.subscription_status !== 'past_due' &&
        (p.payment_method ?? 'pix') === 'pix' &&
        Boolean(p.subscription_period_end)
    )
    .map(p => p.id);
  const paidOrdersByUser = new Map<string, Array<{ plan_id: string }>>();
  if (pixProfileIds.length > 0) {
    const allPaidOrders = await inChunks(pixProfileIds, BATCH_CHUNK_SIZE, async chunk => {
      const { data } = await adminClient
        .from('billing_orders')
        .select('user_id, plan_id, paid_at')
        .in('user_id', chunk)
        .eq('status', 'PAID')
        .order('paid_at', { ascending: false });
      return (data ?? []) as Array<{ user_id: string; plan_id: string; paid_at: string | null }>;
    });
    for (const order of allPaidOrders) {
      const list = paidOrdersByUser.get(order.user_id) ?? [];
      if (list.length < 5) list.push({ plan_id: order.plan_id });
      paidOrdersByUser.set(order.user_id, list);
    }
  }

  let sentCount = 0;
  let failedCount = 0;
  let queue: QueuedEmail[] = [];
  const problems: string[] = [];
  /** Envia o que está na fila. Um bloco com problema não impede os seguintes. */
  const flush = async () => {
    const emails = queue;
    queue = [];
    try {
      const { sent, failed } = await sendEmailBatches({ apiKey: resendApiKey, emails, adminClient });
      sentCount += sent;
      failedCount += failed;
    } catch (err: unknown) {
      problems.push(err instanceof Error ? err.message : String(err));
    }
  };

  for (const profile of profiles) {
    if (!profile.email) continue;

    if (profile.subscription_status === 'past_due') {
      const episode = String(profile.subscription_period_end ?? '').slice(0, 10);
      const pastDueKey = `past-due-${profile.id}-${episode}`;
      if (!profile.subscription_period_end) continue;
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
      queue.push({
        to: profile.email,
        subject,
        text,
        html,
        idempotencyKey: pastDueKey,
        templateId: 'card_payment_failed_past_due',
        userId: profile.id,
      });
      continue;
    }

    if ((profile.payment_method ?? 'pix') === 'pix' && profile.subscription_period_end) {
      const endMs = Date.parse(profile.subscription_period_end);
      const diffDays = Math.ceil((endMs - nowMs) / DAY_MS);
      const periodIsoDay = String(profile.subscription_period_end).slice(0, 10);
      const periodBr = formatDatePtBr(profile.subscription_period_end);

      // Pedidos pagos já pré-carregados em lote (ordenados do mais recente ao mais antigo).
      const paidOrders = paidOrdersByUser.get(profile.id) ?? [];

      const latestPlanId = paidOrders?.[0]?.plan_id;
      const latestPlan =
        latestPlanId === 'pro_monthly'
          ? 'monthly'
          : latestPlanId === 'pro_semiannual'
            ? 'semiannual'
            : 'annual';
      const monthlyCount = (paidOrders || []).filter(o => o.plan_id === 'pro_monthly').length;

      const stage = pixReminderStage(diffDays);
      if (stage) {
        const msg = buildPixExpiringEmail(profile.display_name, diffDays, periodBr, latestPlan);
        queue.push({
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: `pix-expiring-${profile.id}-${stage}d-${periodIsoDay}`,
          templateId: 'pix_expiring_reminder',
          userId: profile.id,
        });
      }

      // Recuperação D+2 para PIX vencido há 1..3 dias.
      const daysOverdue = Math.floor((nowMs - endMs) / DAY_MS);
      const recoveryKey = `pix-expired-recovery-${profile.id}-${periodIsoDay}`;
      if (daysOverdue >= 1 && daysOverdue <= 3) {
        const msg = buildPixExpiredRecoveryEmail(profile.display_name, periodBr, latestPlan);
        queue.push({
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: recoveryKey,
          templateId: 'pix_expired_recovery',
          userId: profile.id,
        });
      }

      // Convite Mensal -> Anual para quem já renovou >= 2 vezes no mensal e ainda está ativo.
      const quarterKey = `monthly-to-annual-${profile.id}-${now.getUTCFullYear()}Q${Math.floor(now.getUTCMonth() / 3) + 1}`;
      if (
        latestPlan === 'monthly' &&
        monthlyCount >= 2 &&
        diffDays > 7
      ) {
        const msg = buildMonthlyToAnnualNudgeEmail(profile.display_name);
        queue.push({
          to: profile.email,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          idempotencyKey: quarterKey,
          templateId: 'monthly_to_annual_nudge',
          userId: profile.id,
        });
      }
    }
  }

  await flush();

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
    const msg = buildTrialExpiredEmail(profile.display_name);
    queue.push({
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: expiredKey,
      templateId: 'pro_trial_expired',
      userId: profile.id,
    });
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
      if (hoursSinceStart >= 0 && hoursSinceStart <= 36) {
        const welcome = buildTrialWelcomeEmail(profile.display_name, endBr);
        queue.push({
          to: profile.email,
          subject: welcome.subject,
          text: welcome.text,
          html: welcome.html,
          idempotencyKey: welcomeKey,
          templateId: 'pro_trial_welcome',
          userId: profile.id,
        });
      }
    }

    const diffDays = Math.ceil((Date.parse(profile.subscription_period_end) - nowMs) / DAY_MS);
    const trialKey = `trial-ending-${profile.id}-${diffDays}d`;
    if (diffDays !== 2 && diffDays !== 1) continue;
    const msg = buildTrialEndingEmail(profile.display_name, diffDays, endBr);
    queue.push({
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: trialKey,
      templateId: 'pro_trial_ending',
      userId: profile.id,
    });
  }

  await flush();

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
  const uniquePendingOrders: typeof pendingPix = [];
  for (const order of pendingPix) {
    if (!order.user_id || pixPendingUsers.has(order.user_id)) continue;
    pixPendingUsers.add(order.user_id);
    uniquePendingOrders.push(order);
  }
  const pendingProfilesMap = new Map<
    string,
    {
      id: string;
      email: string | null;
      display_name: string | null;
      email_verified: boolean;
      plan_tier: string;
      subscription_period_end: string | null;
    }
  >();
  if (uniquePendingOrders.length > 0) {
    const rows = await inChunks(
      uniquePendingOrders.map(order => order.user_id),
      BATCH_CHUNK_SIZE,
      async chunk => {
        const { data } = await adminClient
          .from('profiles')
          .select('id, email, display_name, email_verified, plan_tier, subscription_period_end')
          .in('id', chunk);
        return (data ?? []) as Array<{
          id: string;
          email: string | null;
          display_name: string | null;
          email_verified: boolean;
          plan_tier: string;
          subscription_period_end: string | null;
        }>;
      }
    );
    for (const row of rows) {
      pendingProfilesMap.set(row.id, row);
    }
  }
  for (const order of uniquePendingOrders) {
    const profile = pendingProfilesMap.get(order.user_id);
    if (!profile?.email || !profile.email_verified) continue;
    // Já é Pro com dias pagos (pagou outro pedido): nada a cobrar.
    if (profile.plan_tier === 'pro' && profile.subscription_period_end && Date.parse(profile.subscription_period_end) > nowMs) continue;
    const pixKey = `pix-pending-${order.id}`;
    const msg = buildPixPendingEmail({
      displayName: profile.display_name,
      planId: order.plan_id,
      amountCents: order.amount_cents,
      checkoutUrl: order.checkout_url,
    });
    queue.push({
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: pixKey,
      templateId: 'pix_pending_recovery',
      userId: order.user_id,
    });
  }

  await flush();

  // Link de descadastro assinado (página do site + cabeçalho de um clique).
  const unsubscribeSecret = Deno.env.get('EMAIL_UNSUBSCRIBE_SECRET') ?? '';
  const linksFor = (userId: string, list: 'engagement' | 'digest') =>
    buildUnsubscribeLinks(userId, list, unsubscribeSecret, supabaseUrl);

  // E-mails de acompanhamento: ligados por padrão (engagement_emails_opt_in), retrato vem do app.
  const sendEngagement = async (
    profile: { id: string; email: string },
    key: string,
    templateId: string,
    build: (unsubscribeUrl?: string) => { subject: string; text: string; html: string }
  ) => {
    const links = await linksFor(profile.id, 'engagement');
    const msg = build(links?.pageUrl);
    queue.push({
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: key,
      templateId,
      headers: links?.headers,
      userId: profile.id,
    });
  };

  // Retrato de até 30 dias: retenção (7 dias parado, 30 dias para a prova), revisões e marcos.
  const todayIsoBr = new Date(nowMs - 3 * 3_600_000).toISOString().slice(0, 10);
  const snapshotProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, study_snapshot, study_snapshot_at')
      .eq('email_verified', true)
      .eq('engagement_emails_opt_in', true)
      .gte('study_snapshot_at', new Date(nowMs - 30 * DAY_MS).toISOString())
      .order('id')
      .range(from, to)
  );
  // Pré-carrega em lote chaves de marcos de horas já enviadas (evita N+1 em email_logs).
  const candidateHourMilestoneKeys: string[] = [];
  for (const profile of snapshotProfiles) {
    if (!profile.email) continue;
    const snapshotAgeDays = (nowMs - Date.parse(profile.study_snapshot_at)) / DAY_MS;
    if (snapshotAgeDays > 2) continue;
    const snapshot = (profile.study_snapshot ?? {}) as Record<string, unknown>;
    const hours = highestMilestone((Number(snapshot.totalMinutesAllTime) || 0) / 60, HOUR_MILESTONES);
    if (hours !== null) candidateHourMilestoneKeys.push(`milestone-hours-${profile.id}-${hours}`);
  }
  const sentHourMilestoneKeys = new Set<string>();
  if (candidateHourMilestoneKeys.length > 0) {
    const loggedKeys = await inChunks(candidateHourMilestoneKeys, BATCH_CHUNK_SIZE, async chunk => {
      const { data } = await adminClient
        .from('email_logs')
        .select('idempotency_key')
        .in('idempotency_key', chunk)
        .neq('status', 'failed');
      return (data ?? []) as Array<{ idempotency_key: string }>;
    });
    for (const row of loggedKeys) {
      if (row.idempotency_key) sentHourMilestoneKeys.add(row.idempotency_key);
    }
  }

  for (const profile of snapshotProfiles) {
    if (!profile.email) continue;
    const snapshot = (profile.study_snapshot ?? {}) as Record<string, unknown>;
    const lastStudyOn = typeof snapshot.lastStudyOn === 'string' ? snapshot.lastStudyOn : '';
    const daysSinceStudy = lastStudyOn ? Math.round((Date.parse(todayIsoBr) - Date.parse(lastStudyOn)) / DAY_MS) : null;
    const snapshotAgeDays = (nowMs - Date.parse(profile.study_snapshot_at)) / DAY_MS;

    for (const nudge of retentionNudges(profile.id, snapshot, todayIsoBr)) {
      await sendEngagement(
        profile,
        nudge.key,
        nudge.kind === 'inactive_7d' ? 'reactivation_7d' : 'exam_30d',
        url => buildRetentionEmail(profile.display_name, nudge, url)
      );
    }

    // Revisões: 10 ou mais vencidas e sem estudar há 3 dias; retrato de até 14 dias; um a cada 14 dias.
    const dueReviews = Number(snapshot.dueReviewsCount) || 0;
    if (snapshotAgeDays <= 14 && dueReviews >= 10 && daysSinceStudy !== null && daysSinceStudy >= 3) {
      await sendEngagement(
        profile,
        `reviews-due-${profile.id}-${Math.floor(nowMs / (14 * DAY_MS))}`,
        'reviews_due',
        url => buildReviewsDueEmail(profile.display_name, dueReviews, url)
      );
    }

    // Marcos: só com retrato de até 2 dias (acabou de alcançar); o maior marco, uma vez cada.
    if (snapshotAgeDays > 2) continue;
    const hours = highestMilestone((Number(snapshot.totalMinutesAllTime) || 0) / 60, HOUR_MILESTONES);
    const streak = highestMilestone(Number(snapshot.streakDays) || 0, STREAK_MILESTONES);
    if (hours !== null && !sentHourMilestoneKeys.has(`milestone-hours-${profile.id}-${hours}`)) {
      await sendEngagement(profile, `milestone-hours-${profile.id}-${hours}`, 'milestone_hours', url =>
        buildMilestoneEmail(profile.display_name, { kind: 'hours', value: hours }, url)
      );
    } else if (streak !== null && lastStudyOn && daysSinceStudy !== null && daysSinceStudy <= 1) {
      // A chave leva o início da sequência: uma sequência nova pode ganhar o marco de novo.
      const streakStart = new Date(Date.parse(lastStudyOn) - (Number(snapshot.streakDays) - 1) * DAY_MS)
        .toISOString()
        .slice(0, 10);
      await sendEngagement(profile, `milestone-streak-${profile.id}-${streak}-${streakStart}`, 'milestone_streak', url =>
        buildMilestoneEmail(profile.display_name, { kind: 'streak', value: streak }, url)
      );
    }
  }

  await flush();

  // Lembrete diário de revisões (Pro, opcional): agenda de contagens de até 15 dias enviada pelo app.
  const reviewProfiles = await fetchAll((from, to) =>
    adminClient
      .from('profiles')
      .select('id, email, display_name, plan_tier, subscription_status, subscription_period_end, daily_reviews_schedule')
      .eq('daily_reviews_opt_in', true)
      .eq('email_verified', true)
      .in('plan_tier', ['pro', 'mentor'])
      .in('subscription_status', ['active', 'trialing'])
      .gte('daily_reviews_schedule_at', new Date(nowMs - 15 * DAY_MS).toISOString())
      .order('id')
      .range(from, to)
  );
  for (const profile of reviewProfiles) {
    if (!profile.email) continue;
    // Mesma regra de has_active_pro: período vencido não recebe.
    if (profile.subscription_period_end && Date.parse(profile.subscription_period_end) <= nowMs) continue;
    const due = dueReviewsUpTo(profile.daily_reviews_schedule as Record<string, unknown> | null, todayIsoBr);
    if (due <= 0) continue;
    const links = await linksFor(profile.id, 'reviews');
    const msg = buildDailyReviewsEmail(profile.display_name, due, links?.pageUrl);
    queue.push({
      to: profile.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      idempotencyKey: `daily-reviews-${profile.id}-${todayIsoBr}`,
      templateId: 'daily_reviews',
      headers: links?.headers,
      userId: profile.id,
    });
  }

  await flush();

  // Resumo semanal: os totais vêm do próprio app (set_weekly_digest); resumo velho não sai.
  const todayBr = new Date(nowMs - 3 * 3_600_000);
  const weekday = todayBr.getUTCDay();
  if (weekday === 1 || weekday === 2) {
    // A chave leva sempre a segunda: na terça só sai para quem não recebeu ontem.
    const sendDate = new Date(todayBr.getTime() - (weekday - 1) * DAY_MS).toISOString().slice(0, 10);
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
      if (!profile.email || !summary) continue;
      const links = await linksFor(profile.id, 'digest');
      const msg = buildWeeklyDigest(profile.display_name, summary, links?.pageUrl);
      queue.push({
        to: profile.email,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        idempotencyKey: digestKey,
        templateId: 'weekly_study_digest',
        headers: links?.headers,
        userId: profile.id,
      });
    }
  }

  await flush();

  if (failedCount > 0 || problems.length) {
    await sendOpsAlert(
      'subscription-lifecycle-cron',
      502,
      [
        failedCount ? `${failedCount} e-mail(s) não saíram pelo Resend (veja email_logs com status failed).` : '',
        ...problems,
      ]
        .filter(Boolean)
        .join(' ')
    );
  }
  return Response.json({ ok: true, sentCount, failedCount });
});

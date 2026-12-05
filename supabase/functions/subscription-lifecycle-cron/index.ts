/**
 * Supabase Edge Function: subscription-lifecycle-cron
 *
 * Job diário para enviar lembretes de vencimento PIX (D-7 e D-1), alertas de cartão `past_due` e
 * avisos de fim do teste grátis (D-2 e D-0), devolvendo ao Free os testes vencidos.
 * Às segundas (horário de Brasília) envia também o resumo semanal a quem ligou o opt-in.
 * Todo dia, a quem ligou o resumo: aviso após 7 dias sem estudo e a 30 dias da prova.
 */

import { sendOpsAlert, serveWithAlerts } from '../_shared/ops-alert.ts';
import { createClient } from '../_shared/supabase.ts';
import { sendTransactionalEmail } from '../_shared/resend-mailer.ts';
import { escapeHtml } from '../_shared/resend-webhook-logic.ts';
import { buildRetentionEmail, buildTrialEndingEmail, buildWeeklyDigest, retentionNudges } from '../_shared/weekly-digest.ts';

/** Mesma tolerância de has_active_pro (banco) e resolveEntitlements (app). */
const GRACE_DAYS = 3;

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
  const { data: profiles } = await adminClient
    .from('profiles')
    .select('id, email, display_name, plan_tier, subscription_status, payment_method, subscription_period_end, card_last4')
    .eq('plan_tier', 'pro')
    .in('subscription_status', ['active', 'past_due']);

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
  for (const profile of profiles || []) {
    if (!profile.email) continue;

    if (profile.subscription_status === 'past_due') {
      // Um aviso por episódio de inadimplência: o vencimento não muda até o pagamento.
      const episode = String(profile.subscription_period_end ?? '').slice(0, 10);
      const pastDueKey = `past-due-${profile.id}-${episode}`;
      if (!profile.subscription_period_end || (await alreadySent(pastDueKey))) continue;
      const graceEndBr = formatDatePtBr(
        new Date(Date.parse(profile.subscription_period_end) + GRACE_DAYS * 86_400_000).toISOString()
      );
      const subject = `Ação necessária: não foi possível renovar seu cartão${profile.card_last4 ? ` (final ${profile.card_last4})` : ''}`;
      const text = `Olá, ${profile.display_name || 'Estudante'}. A renovação do seu cartão foi recusada. Seu acesso Pro continua até ${graceEndBr} para você regularizar o pagamento em https://extratoestudos.com.br/app.`;
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject,
        text,
        html: `<p>${escapeHtml(text)}</p>`,
        idempotencyKey: pastDueKey,
        templateId: 'card_payment_failed_past_due',
        userId: profile.id,
        adminClient,
      });
      if (result.ok) sentCount++;
      else failedCount++;
      continue;
    }

    if (profile.payment_method === 'pix' && profile.subscription_period_end) {
      const diffDays = Math.ceil(
        (new Date(profile.subscription_period_end).getTime() - now.getTime()) / 86_400_000
      );
      const pixKey = `pix-expiring-${profile.id}-${diffDays}d-${String(profile.subscription_period_end).slice(0, 10)}`;
      if ((diffDays === 7 || diffDays === 1) && !(await alreadySent(pixKey))) {
        const periodBr = formatDatePtBr(profile.subscription_period_end);
        const subject =
          diffDays === 1
            ? 'Seu Extrato Pro vence amanhã — renove sem perder a sincronização'
            : `Seu Extrato Pro vence em 7 dias (${periodBr})`;
        const text = `Olá, ${profile.display_name || 'Estudante'}. Seu período Pro via PIX vence em ${periodBr}. Renove em menos de 1 minuto em https://extratoestudos.com.br/app.`;
        const result = await sendTransactionalEmail({
          apiKey: resendApiKey,
          to: profile.email,
          subject,
          text,
          html: `<p>${escapeHtml(text)}</p>`,
          idempotencyKey: pixKey,
          templateId: 'pix_expiring_reminder',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
        else failedCount++;
      }
    }
  }

  // Teste grátis: quem já venceu volta ao Free (o acesso já tinha acabado pela data);
  // quem vence em 2 dias ou nas próximas 24 h recebe um aviso.
  await adminClient
    .from('profiles')
    .update({ plan_tier: 'free', subscription_status: 'inactive', updated_at: now.toISOString() })
    .eq('subscription_status', 'trialing')
    .lt('subscription_period_end', now.toISOString());

  const { data: trialProfiles } = await adminClient
    .from('profiles')
    .select('id, email, display_name, subscription_period_end')
    .eq('subscription_status', 'trialing')
    .eq('email_verified', true)
    .gte('subscription_period_end', now.toISOString());

  for (const profile of trialProfiles || []) {
    if (!profile.email || !profile.subscription_period_end) continue;
    const diffDays = Math.ceil((Date.parse(profile.subscription_period_end) - now.getTime()) / 86_400_000);
    const trialKey = `trial-ending-${profile.id}-${diffDays}d`;
    if ((diffDays !== 2 && diffDays !== 1) || (await alreadySent(trialKey))) continue;
    const { subject, text } = buildTrialEndingEmail(
      profile.display_name,
      diffDays,
      formatDatePtBr(profile.subscription_period_end)
    );
    const result = await sendTransactionalEmail({
      apiKey: resendApiKey,
      to: profile.email,
      subject,
      text,
      html: text.split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join(''),
      idempotencyKey: trialKey,
      templateId: 'pro_trial_ending',
      userId: profile.id,
      adminClient,
    });
    if (result.ok) sentCount++;
    else failedCount++;
  }

  // Resumo semanal: os totais vêm do próprio app (set_weekly_digest); resumo velho não sai.
  const todayBr = new Date(now.getTime() - 3 * 3_600_000);
  if (todayBr.getUTCDay() === 1) {
    const sendDate = todayBr.toISOString().slice(0, 10);
    const { data: digestProfiles } = await adminClient
      .from('profiles')
      .select('id, email, display_name, weekly_digest_summary')
      .eq('weekly_digest_opt_in', true)
      .eq('email_verified', true)
      .gte('weekly_digest_summary_at', new Date(now.getTime() - 8 * 86_400_000).toISOString());

    for (const profile of digestProfiles || []) {
      const summary = profile.weekly_digest_summary as Record<string, unknown> | null;
      const digestKey = `weekly-digest-${profile.id}-${sendDate}`;
      if (!profile.email || !summary || (await alreadySent(digestKey))) continue;
      const { subject, text } = buildWeeklyDigest(profile.display_name, summary);
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject,
        text,
        html: text.split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join(''),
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
  const { data: retentionProfiles } = await adminClient
    .from('profiles')
    .select('id, email, display_name, weekly_digest_summary')
    .eq('weekly_digest_opt_in', true)
    .eq('email_verified', true)
    .not('weekly_digest_summary', 'is', null);

  for (const profile of retentionProfiles || []) {
    const summary = profile.weekly_digest_summary as Record<string, unknown> | null;
    if (!profile.email || !summary) continue;
    for (const nudge of retentionNudges(profile.id, summary, todayIso)) {
      if (await alreadySent(nudge.key)) continue;
      const { subject, text } = buildRetentionEmail(profile.display_name, nudge);
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject,
        text,
        html: text.split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join(''),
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
    await sendOpsAlert('subscription-lifecycle-cron', 502, `${failedCount} e-mail(s) não saíram pelo Resend (veja email_logs com status failed).`);
  }
  return Response.json({ ok: true, sentCount, failedCount });
});

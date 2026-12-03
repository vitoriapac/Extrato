/**
 * Supabase Edge Function: subscription-lifecycle-cron
 *
 * Job diário para enviar lembretes de vencimento PIX (D-7 e D-1) e alertas de cartão `past_due`.
 */

import { createClient } from '../_shared/supabase.ts';
import { sendTransactionalEmail } from '../_shared/resend-mailer.ts';
import { escapeHtml } from '../_shared/resend-webhook-logic.ts';

function formatDatePtBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
}

Deno.serve(async (req: Request) => {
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
  const todayIso = now.toISOString().slice(0, 10);
  const { data: profiles } = await adminClient
    .from('profiles')
    .select('id, email, display_name, plan_tier, subscription_status, payment_method, subscription_period_end, card_last4')
    .eq('plan_tier', 'pro')
    .in('subscription_status', ['active', 'past_due']);

  let sentCount = 0;
  for (const profile of profiles || []) {
    if (!profile.email) continue;

    if (profile.subscription_status === 'past_due') {
      const subject = `Ação necessária: não foi possível renovar seu cartão${profile.card_last4 ? ` (final ${profile.card_last4})` : ''}`;
      const text = `Olá, ${profile.display_name || 'Estudante'}. A renovação do seu cartão foi recusada. Mantivemos seu acesso Pro por 3 dias de cortesia para você regularizar o pagamento em https://extratoestudos.com.br/app.`;
      const result = await sendTransactionalEmail({
        apiKey: resendApiKey,
        to: profile.email,
        subject,
        text,
        html: `<p>${escapeHtml(text)}</p>`,
        idempotencyKey: `past-due-${profile.id}-${todayIso}`,
        templateId: 'card_payment_failed_past_due',
        userId: profile.id,
        adminClient,
      });
      if (result.ok) sentCount++;
      continue;
    }

    if (profile.payment_method === 'pix' && profile.subscription_period_end) {
      const diffDays = Math.ceil(
        (new Date(profile.subscription_period_end).getTime() - now.getTime()) / 86_400_000
      );
      if (diffDays === 7 || diffDays === 1) {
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
          idempotencyKey: `pix-expiring-${profile.id}-${diffDays}d-${todayIso}`,
          templateId: 'pix_expiring_reminder',
          userId: profile.id,
          adminClient,
        });
        if (result.ok) sentCount++;
      }
    }
  }

  return Response.json({ ok: true, sentCount });
});

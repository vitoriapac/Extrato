/**
 * Supabase Edge Function: refund-request
 *
 * Pedido de reembolso pelo próprio titular, até 7 dias depois do pagamento (Art. 49 do CDC).
 * A API da AbacatePay não estorna: a função grava o pedido em `refund_requests` e avisa a
 * operação por e-mail (OPS_ALERT_EMAIL), que estorna no painel da AbacatePay. O webhook
 * billing.refunded devolve a conta ao Free.
 * Segredos: SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, OPS_ALERT_EMAIL.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { sendTransactionalEmail } from '../_shared/resend-mailer.ts';
import { escapeHtml } from '../_shared/resend-webhook-logic.ts';
import { renderBrandedEmailHtml } from '../_shared/email-layout.ts';

const REFUND_WINDOW_MS = 7 * 86_400_000;

/** Mesmos códigos de CANCEL_REASONS (app) e do CHECK de refund_requests.reason_code. */
const REASON_LABELS: Record<string, string> = {
  price: 'Preço',
  not_using: 'Não estou usando',
  missing_feature: 'Falta um recurso',
  passed_exam: 'Já fiz a prova',
  other: 'Outro motivo',
};

function toHtml(text: string): string {
  return text.split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join('');
}

serveWithAlerts('refund-request', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'authorization, x-client-info, apikey, content-type');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Token inválido.' }, { status: 401, headers: CORS_HEADERS });
  }

  const body = (await req.json().catch(() => ({}))) as { reason?: unknown; reasonCode?: unknown };
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) || null : null;
  const reasonCode =
    typeof body.reasonCode === 'string' && Object.hasOwn(REASON_LABELS, body.reasonCode) ? body.reasonCode : null;

  const { id, email, emailVerified, displayName } = auth.profile;
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

  const { data: order, error: orderError } = await admin
    .from('billing_orders')
    .select('id, amount_cents, plan_id, paid_at, provider_billing_id')
    .eq('user_id', id)
    .eq('status', 'PAID')
    .order('paid_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (orderError) {
    console.error('refund-request: falha ao buscar pedido', orderError.message);
    return Response.json({ error: 'Não foi possível registrar o pedido agora.' }, { status: 500, headers: CORS_HEADERS });
  }
  if (!order) {
    return Response.json({ error: 'Não encontramos um pagamento para reembolsar.' }, { status: 404, headers: CORS_HEADERS });
  }

  const paidAt = Date.parse(order.paid_at ?? '');
  if (!Number.isFinite(paidAt) || Date.now() - paidAt > REFUND_WINDOW_MS) {
    return Response.json(
      { error: 'O prazo de 7 dias para reembolso deste pagamento terminou. Fale com suporte@extratoestudos.com.br.' },
      { status: 409, headers: CORS_HEADERS }
    );
  }

  // order_id é UNIQUE: um segundo clique não cria outro pedido nem outro aviso.
  const { error: insertError } = await admin
    .from('refund_requests')
    .insert({ order_id: order.id, user_id: id, reason, reason_code: reasonCode });
  if (insertError?.code === '23505') {
    return Response.json({ ok: true, alreadyRequested: true }, { headers: CORS_HEADERS });
  }
  if (insertError) {
    console.error('refund-request: falha ao gravar pedido', insertError.message);
    return Response.json({ error: 'Não foi possível registrar o pedido agora.' }, { status: 500, headers: CORS_HEADERS });
  }

  const apiKey = Deno.env.get('RESEND_API_KEY') ?? '';
  const amount = (order.amount_cents / 100).toFixed(2).replace('.', ',');
  const opsTo = Deno.env.get('OPS_ALERT_EMAIL') ?? '';
  if (opsTo) {
    const text = [
      `Pedido de reembolso de R$ ${amount} (${order.plan_id}).`,
      `Cobrança AbacatePay: ${order.provider_billing_id}`,
      `Pedido interno: ${order.id}`,
      `Titular: ${email || 'sem e-mail'} (perfil ${id})`,
      `Motivo: ${(reasonCode && REASON_LABELS[reasonCode]) || 'não informado'}${reason ? ` (${reason})` : ''}`,
      'Estorne no painel da AbacatePay. O webhook devolve a conta ao Free; se ele não chegar, use "Marcar estornado" no admin.',
    ].join('\n');
    const result = await sendTransactionalEmail({
      apiKey,
      to: opsTo,
      subject: `[Extrato] Pedido de reembolso: R$ ${amount}`,
      text,
      html: toHtml(text),
      idempotencyKey: `refund-request-ops-${order.id}`,
      templateId: 'refund_requested_ops',
      adminClient: admin,
    });
    if (!result.ok) console.error('refund-request: aviso à operação não saiu');
  } else {
    console.error('refund-request: OPS_ALERT_EMAIL ausente, pedido gravado sem aviso', order.id);
  }

  if (email && emailVerified) {
    const paragraphs = [
      `Olá, ${displayName || 'Estudante'}.`,
      `Recebemos seu pedido de reembolso de R$ ${amount}. A devolução é integral e sai pelo mesmo meio do pagamento (PIX para a chave pagadora).`,
      'Quando o estorno for concluído, sua conta volta ao plano Gratuito. Os estudos guardados no seu aparelho continuam lá.',
      'Dúvidas: suporte@extratoestudos.com.br',
    ];
    await sendTransactionalEmail({
      apiKey,
      to: email,
      subject: 'Recebemos seu pedido de reembolso',
      text: paragraphs.join('\n'),
      html: renderBrandedEmailHtml({
        eyebrow: 'Reembolso',
        title: 'Recebemos seu pedido de reembolso',
        paragraphs,
        ctaLabel: 'Abrir Minha conta',
        ctaUrl: 'https://extratoestudos.com.br/app?conta=1',
      }),
      idempotencyKey: `refund-request-user-${order.id}`,
      templateId: 'refund_requested',
      userId: id,
      adminClient: admin,
    });
  }

  return Response.json({ ok: true }, { headers: CORS_HEADERS });
});

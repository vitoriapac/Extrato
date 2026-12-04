/**
 * Supabase Edge Function: resend-webhook
 *
 * Atualiza o status de entrega dos e-mails transacionais em `public.email_logs`
 * a partir dos eventos do Resend (`email.delivered`, `email.opened`, `email.bounced`, `email.complained`).
 * Exige RESEND_WEBHOOK_SECRET (whsec_...) e verifica a assinatura Svix sobre o corpo bruto.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { createClient } from '../_shared/supabase.ts';
import { MAX_BODY_BYTES } from '../_shared/webhook-logic.ts';
import {
  emailStatusForEvent,
  statusesBelow,
  verifySvixSignature,
} from '../_shared/resend-webhook-logic.ts';

serveWithAlerts('resend-webhook', async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  const secret = Deno.env.get('RESEND_WEBHOOK_SECRET');
  if (!secret) {
    console.error('resend-webhook: RESEND_WEBHOOK_SECRET ausente');
    return Response.json({ error: 'Webhook não configurado.' }, { status: 500 });
  }

  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return Response.json({ error: 'Corpo grande demais.' }, { status: 413 });
  }
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return Response.json({ error: 'Corpo grande demais.' }, { status: 413 });
  }

  const valid = await verifySvixSignature({
    secret,
    id: req.headers.get('svix-id'),
    timestamp: req.headers.get('svix-timestamp'),
    signature: req.headers.get('svix-signature'),
    rawBody,
  });
  if (!valid) {
    return Response.json({ error: 'Assinatura inválida.' }, { status: 401 });
  }

  let payload: { type?: string; data?: { email_id?: string } };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const nextStatus = emailStatusForEvent(payload.type);
  const emailId = payload.data?.email_id;
  if (!nextStatus || !emailId) {
    return Response.json({ ok: true, ignored: true });
  }

  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const { error } = await adminClient
    .from('email_logs')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('provider_message_id', emailId)
    .in('status', statusesBelow(nextStatus));
  if (error) {
    // 500 faz o Resend reenviar; o UPDATE é idempotente.
    console.error('resend-webhook: falha ao atualizar email_logs', error.message);
    return Response.json({ error: 'Falha interna.' }, { status: 500 });
  }

  return Response.json({ ok: true, status: nextStatus });
});

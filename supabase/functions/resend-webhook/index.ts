/**
 * Supabase Edge Function: resend-webhook
 *
 * Atualiza o status de entrega dos e-mails transacionais em `public.email_logs`
 * a partir dos eventos do Resend (`email.delivered`, `email.opened`, `email.bounced`, `email.complained`).
 */

import { createClient } from '../_shared/supabase.ts';

const EVENT_STATUS_MAP: Record<string, string> = {
  'email.sent': 'sent',
  'email.delivered': 'delivered',
  'email.opened': 'opened',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
};

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  }

  const webhookSecret = Deno.env.get('RESEND_WEBHOOK_SECRET');
  if (webhookSecret) {
    const provided = req.headers.get('x-webhook-secret') || '';
    if (provided !== webhookSecret) {
      return Response.json({ error: 'Assinatura inválida.' }, { status: 401 });
    }
  }

  const payload = (await req.json().catch(() => ({}))) as {
    type?: string;
    data?: { email_id?: string };
  };

  const nextStatus = payload.type ? EVENT_STATUS_MAP[payload.type] : undefined;
  const emailId = payload.data?.email_id;

  if (!nextStatus || !emailId) {
    return Response.json({ ok: true, ignored: true });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  await adminClient
    .from('email_logs')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('provider_message_id', emailId);

  return Response.json({ ok: true, status: nextStatus });
});

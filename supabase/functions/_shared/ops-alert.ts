/**
 * Alertas de operação por e-mail (Resend) quando uma Edge Function falha (5xx ou exceção).
 * Destino: segredo OPS_ALERT_EMAIL; sem ele, nada é enviado. No máximo um e-mail por função,
 * status e hora (dedupe pela idempotency_key em email_logs). O detalhe fica nos logs do Supabase.
 */

import { sendTransactionalEmail } from './resend-mailer.ts';
import { escapeHtml } from './resend-webhook-logic.ts';

/** Monta o alerta. Puro, testável sob Node. */
export function buildOpsAlert(params: { fn: string; status: number; detail: string; now: Date }) {
  const hour = params.now.toISOString().slice(0, 13);
  const detail = params.detail.slice(0, 500);
  return {
    key: `ops-${params.fn}-${params.status}-${hour}`,
    subject: `[Extrato] Falha em ${params.fn} (HTTP ${params.status})`,
    text: [
      `A função ${params.fn} respondeu ${params.status} em ${params.now.toISOString()}.`,
      detail ? `Detalhe: ${detail}` : '',
      'Mais detalhes em Supabase > Edge Functions > Logs. Outros erros desta função nesta hora não geram novo e-mail.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

export async function sendOpsAlert(fn: string, status: number, detail: string): Promise<void> {
  const to = Deno.env.get('OPS_ALERT_EMAIL') ?? '';
  const apiKey = Deno.env.get('RESEND_API_KEY') ?? '';
  if (!to || !apiKey) return;
  try {
    // import dinâmico: mantém buildOpsAlert carregável no Node (o esm.sh só resolve no Deno).
    const { createClient } = await import('./supabase.ts');
    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const alert = buildOpsAlert({ fn, status, detail, now: new Date() });
    const { data } = await admin
      .from('email_logs')
      .select('id')
      .eq('idempotency_key', alert.key)
      .neq('status', 'failed')
      .limit(1);
    if (data && data.length > 0) return;
    await sendTransactionalEmail({
      apiKey,
      to,
      subject: alert.subject,
      text: alert.text,
      html: alert.text.split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join(''),
      idempotencyKey: alert.key,
      templateId: 'ops_alert',
      adminClient: admin,
    });
  } catch (err) {
    console.warn('ops-alert: não foi possível avisar', err instanceof Error ? err.message : err);
  }
}

/** Deno.serve que alerta em 5xx e transforma exceção não tratada em 500 com alerta. */
export function serveWithAlerts(fn: string, handler: (req: Request) => Promise<Response>): void {
  Deno.serve(async (req: Request) => {
    let response: Response;
    try {
      response = await handler(req);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`${fn}: exceção não tratada`, message);
      await sendOpsAlert(fn, 500, message);
      return Response.json({ error: 'Falha interna.' }, { status: 500 });
    }
    if (response.status >= 500) {
      const body = await response.clone().text().catch(() => '');
      await sendOpsAlert(fn, response.status, body);
    }
    return response;
  });
}

/**
 * Supabase Edge Function: email-unsubscribe
 *
 * Descadastro sem login, por link assinado (u = perfil, l = lista, t = HMAC; ver _shared/unsubscribe.ts).
 * - POST do botão da página descadastrar.html (JSON ou query) ou do cliente de e-mail (RFC 8058, um clique).
 * - engagement: desliga os e-mails de acompanhamento e apaga o retrato de estudo (e as contagens do último pagamento).
 * - digest: desliga o resumo semanal e apaga os totais da semana.
 * - reviews: desliga o lembrete diário de revisões e apaga a agenda de contagens.
 * Segredo: EMAIL_UNSUBSCRIBE_SECRET.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { createClient } from '../_shared/supabase.ts';
import { verifyUnsubscribeToken } from '../_shared/unsubscribe.ts';

serveWithAlerts('email-unsubscribe', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'content-type');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  let body: Record<string, unknown> = {};
  if ((req.headers.get('content-type') ?? '').includes('application/json')) {
    body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  }
  const pick = (key: string) => {
    const value = url.searchParams.get(key) ?? body[key];
    return typeof value === 'string' ? value.slice(0, 200) : '';
  };
  const userId = pick('u');
  const list = pick('l');
  const token = pick('t');

  const secret = Deno.env.get('EMAIL_UNSUBSCRIBE_SECRET') ?? '';
  if (!(await verifyUnsubscribeToken(userId, list, token, secret))) {
    return Response.json({ error: 'Link de descadastro inválido.' }, { status: 400, headers: CORS_HEADERS });
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const now = new Date().toISOString();
  const update =
    list === 'digest'
      ? { weekly_digest_opt_in: false, weekly_digest_summary: null, weekly_digest_summary_at: null, updated_at: now }
      : list === 'reviews'
        ? { daily_reviews_opt_in: false, daily_reviews_schedule: null, daily_reviews_schedule_at: null, updated_at: now }
        : {
          engagement_emails_opt_in: false,
          study_snapshot: null,
          study_snapshot_at: null,
          study_totals_at_payment: null,
          updated_at: now,
        };
  const { error } = await admin.from('profiles').update(update).eq('id', userId);
  if (error) {
    console.error('email-unsubscribe: falha ao atualizar perfil', error.message);
    return Response.json({ error: 'Não foi possível descadastrar agora.' }, { status: 500, headers: CORS_HEADERS });
  }
  return Response.json({ ok: true, list }, { headers: CORS_HEADERS });
});

/**
 * Supabase Edge Function: account-email
 *
 * E-mails disparados pelo app logado, na hora do evento (cada um sai uma vez só por conta):
 * - welcome: boas-vindas logo depois do cadastro (só contas criadas nos últimos 7 dias).
 * - first_session: parabéns pela primeira sessão registrada (respeita "E-mails de acompanhamento").
 * Só envia ao e-mail verificado do próprio titular. Segredos: RESEND_API_KEY, EMAIL_UNSUBSCRIBE_SECRET.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { sendUserEmailOnce } from '../_shared/user-email.ts';
import { buildUnsubscribeLinks } from '../_shared/unsubscribe.ts';
import { buildFirstSessionDoneEmail, buildSignupWelcomeEmail } from '../_shared/weekly-digest.ts';

const WELCOME_WINDOW_MS = 7 * 86_400_000;

serveWithAlerts('account-email', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'authorization, x-client-info, apikey, content-type');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) return Response.json({ error: 'Sessão inválida.' }, { status: 401, headers: CORS_HEADERS });

  const body = (await req.json().catch(() => ({}))) as { event?: unknown };
  const event = body.event === 'welcome' || body.event === 'first_session' ? body.event : '';
  if (!event) return Response.json({ error: 'Evento inválido.' }, { status: 400, headers: CORS_HEADERS });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const userId = auth.profile.id;

  const { data: row } = await admin
    .from('profiles')
    .select('created_at, engagement_emails_opt_in')
    .eq('id', userId)
    .maybeSingle();
  if (!row) return Response.json({ ok: true, sent: false }, { headers: CORS_HEADERS });

  if (event === 'welcome') {
    // Conta antiga que só agora abriu o app novo não recebe boas-vindas.
    if (Date.now() - Date.parse(row.created_at) > WELCOME_WINDOW_MS) {
      return Response.json({ ok: true, sent: false }, { headers: CORS_HEADERS });
    }
    await sendUserEmailOnce(admin, userId, 'welcome_onboarding', profile => ({
      key: `signup-welcome-${userId}`,
      content: buildSignupWelcomeEmail(profile.display_name),
    }));
    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  if (!row.engagement_emails_opt_in) return Response.json({ ok: true, sent: false }, { headers: CORS_HEADERS });
  const links = await buildUnsubscribeLinks(
    userId,
    'engagement',
    Deno.env.get('EMAIL_UNSUBSCRIBE_SECRET') ?? '',
    supabaseUrl
  );
  await sendUserEmailOnce(admin, userId, 'first_session_done', profile => ({
    key: `first-session-${userId}`,
    content: buildFirstSessionDoneEmail(profile.display_name, links?.pageUrl),
    headers: links?.headers,
  }));
  return Response.json({ ok: true }, { headers: CORS_HEADERS });
});

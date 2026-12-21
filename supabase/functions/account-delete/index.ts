/**
 * Supabase Edge Function: account-delete
 *
 * Exclusão da conta pelo próprio titular (LGPD art. 18, VI). Apaga o perfil (em cascata:
 * estado na nuvem, snapshots e telemetria; cobranças ficam desvinculadas pelo prazo fiscal),
 * os logs de e-mail e a pré-reserva,
 * depois remove o usuário no Clerk e confirma por e-mail.
 * Segredos: CLERK_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { sendTransactionalEmail } from '../_shared/resend-mailer.ts';
import { renderBrandedEmailHtml } from '../_shared/email-layout.ts';

/** O PostgREST já validou a assinatura em authenticateRequest; aqui só se lê o `sub`. */
function tokenSubject(authHeader: string): string | null {
  try {
    const payload = authHeader.replace(/^Bearer\s+/i, '').split('.')[1] ?? '';
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.sub === 'string' ? json.sub : null;
  } catch {
    return null;
  }
}

serveWithAlerts('account-delete', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'authorization, x-client-info, apikey, content-type');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const body = (await req.json().catch(() => ({}))) as { confirm?: unknown };
  if (body.confirm !== true) {
    return Response.json({ error: 'Confirmação ausente.' }, { status: 400, headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  const sub = tokenSubject(req.headers.get('Authorization') ?? '');
  if (!auth || !sub) {
    return Response.json({ error: 'Token inválido.' }, { status: 401, headers: CORS_HEADERS });
  }

  const { id } = auth.profile;
  // E-mail sem verificação pode ser de outra pessoa: não apaga a pré-reserva dela nem lhe escreve.
  const email = auth.profile.emailVerified ? auth.profile.email : '';
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

  // Limpa prints do Caderno de Erros no Storage (com paginação) antes de remover o perfil.
  let offset = 0;
  const PAGE_SIZE = 1000;
  while (true) {
    const { data: storedMedia } = await admin.storage
      .from('error-card-images')
      .list(id, { limit: PAGE_SIZE, offset })
      .catch(() => ({ data: null }));
    if (!Array.isArray(storedMedia) || storedMedia.length === 0) break;
    const paths = storedMedia
      .map(item => (item?.name ? `${id}/${item.name}` : ''))
      .filter(Boolean);
    if (paths.length > 0) {
      await admin.storage.from('error-card-images').remove(paths).catch(() => undefined);
    }
    if (storedMedia.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  // Banco primeiro: se o Clerk falhar, um novo login recria só um perfil free vazio e a pessoa repete.
  const steps = [
    admin.from('email_logs').delete().eq('user_id', id),
    email ? admin.from('pro_waitlist').delete().eq('email', email.toLowerCase()) : Promise.resolve({ error: null }),
    admin.from('profiles').delete().eq('id', id),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      console.error('account-delete: falha no banco', error.message);
      return Response.json({ error: 'Não foi possível excluir os dados agora.' }, { status: 500, headers: CORS_HEADERS });
    }
  }

  // Login nativo do Supabase (admin do /analytics.html) usa sub UUID e não existe no Clerk.
  const isClerkUser = sub.startsWith('user_');
  if (isClerkUser) {
    const clerkResponse = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(sub)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${Deno.env.get('CLERK_SECRET_KEY') ?? ''}` },
    }).catch(() => null);
    if (!clerkResponse || (!clerkResponse.ok && clerkResponse.status !== 404)) {
      console.error('account-delete: falha no Clerk', clerkResponse?.status);
      return Response.json(
        { error: 'Seus dados foram apagados, mas o login não foi removido. Tente de novo.' },
        { status: 502, headers: CORS_HEADERS }
      );
    }
  }

  if (email) {
    const deletedAt = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const text = `Sua conta no Extrato de Estudos foi excluída em ${deletedAt}. Perfil, assinatura e dados salvos na nuvem foram apagados. Os estudos guardados no seu navegador continuam só no seu aparelho.`;
    // Sem adminClient: o log de e-mail recriaria um registro ligado ao titular apagado.
    await sendTransactionalEmail({
      apiKey: Deno.env.get('RESEND_API_KEY') ?? '',
      to: email,
      subject: 'Sua conta no Extrato de Estudos foi excluída',
      text,
      html: renderBrandedEmailHtml({
        eyebrow: 'Exclusão de conta',
        title: 'Sua conta foi excluída',
        paragraphs: [
          `Sua conta no Extrato de Estudos foi excluída em ${deletedAt}.`,
          'Perfil, assinatura e dados salvos na nuvem foram apagados.',
          'Os estudos guardados no seu navegador continuam só no seu aparelho.',
        ],
        footerNote: 'Este é o último e-mail sobre esta conta. Dúvidas: privacidade@extratoestudos.com.br',
      }),
      idempotencyKey: `account-deleted-${id}`,
      templateId: 'lgpd_account_deleted',
    });
  }

  return Response.json({ ok: true }, { headers: CORS_HEADERS });
});

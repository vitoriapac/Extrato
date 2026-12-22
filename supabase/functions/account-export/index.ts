/**
 * Supabase Edge Function: account-export
 *
 * Portabilidade pelo próprio titular (LGPD art. 18, II e V): devolve num JSON tudo o que o
 * banco guarda ligado ao perfil. O app junta isso ao estado local e baixa o arquivo.
 * Segredos: SUPABASE_SERVICE_ROLE_KEY.
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';

serveWithAlerts('account-export', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'authorization, x-client-info, apikey, content-type');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Token inválido.' }, { status: 401, headers: CORS_HEADERS });
  }

  const { id } = auth.profile;
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

  const [profile, studyState, coldArchives, snapshots, orders, refunds, emails, events, waitlist, adminActions] = await Promise.all([
    admin.from('profiles').select('*').eq('id', id).maybeSingle(),
    admin.from('user_study_states').select('*').eq('user_id', id).maybeSingle(),
    admin.from('user_cold_archives').select('*').eq('user_id', id).maybeSingle(),
    admin.from('user_state_snapshots').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    admin.from('billing_orders').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    admin.from('refund_requests').select('*').eq('user_id', id),
    admin.from('email_logs').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    admin.from('app_usage_events').select('*').eq('user_id', id).order('created_at', { ascending: false }),
    admin.from('pro_waitlist').select('*').eq('profile_id', id),
    // Ações da equipe sobre a conta; quem agiu e de qual IP é dado da equipe, não do titular.
    admin.from('admin_audit_logs').select('action, reason, metadata, created_at').eq('target_user_id', id),
  ]);

  const failed = [profile, studyState, coldArchives, snapshots, orders, refunds, emails, events, waitlist, adminActions].find(r => r.error);
  if (failed?.error) {
    console.error('account-export: falha no banco', failed.error.message);
    return Response.json({ error: 'Não foi possível reunir seus dados agora.' }, { status: 500, headers: CORS_HEADERS });
  }

  const orderIds = (orders.data || []).map(order => order.id);
  const renewals = orderIds.length
    ? await admin.from('billing_renewals').select('*').in('order_id', orderIds)
    : { data: [], error: null };
  if (renewals.error) {
    console.error('account-export: falha nas renovações', renewals.error.message);
    return Response.json({ error: 'Não foi possível reunir seus dados agora.' }, { status: 500, headers: CORS_HEADERS });
  }

  // Lista mídias do Caderno de Erros no Storage para portabilidade completa (LGPD).
  const errorCardImages: Array<{ name: string; id: string | null; createdAt: string | null; updatedAt: string | null; sizeBytes: number | null }> = [];
  let mediaOffset = 0;
  const MEDIA_PAGE_SIZE = 1000;
  while (true) {
    const { data: storedMedia } = await admin.storage
      .from('error-card-images')
      .list(id, { limit: MEDIA_PAGE_SIZE, offset: mediaOffset })
      .catch(() => ({ data: null }));
    if (!Array.isArray(storedMedia) || storedMedia.length === 0) break;
    for (const item of storedMedia) {
      if (!item?.name) continue;
      const meta = (item.metadata ?? {}) as { size?: unknown };
      errorCardImages.push({
        name: item.name,
        id: typeof item.id === 'string' ? item.id : null,
        createdAt: typeof item.created_at === 'string' ? item.created_at : null,
        updatedAt: typeof item.updated_at === 'string' ? item.updated_at : null,
        sizeBytes: typeof meta.size === 'number' ? meta.size : null,
      });
    }
    if (storedMedia.length < MEDIA_PAGE_SIZE) break;
    mediaOffset += MEDIA_PAGE_SIZE;
  }

  return Response.json(
    {
      exportedAt: new Date().toISOString(),
      profile: profile.data,
      cloudStudyState: studyState.data,
      cloudColdArchives: coldArchives.data,
      cloudSnapshots: snapshots.data || [],
      errorCardImages,
      billingOrders: orders.data || [],
      billingRenewals: renewals.data || [],
      refundRequests: refunds.data || [],
      emailLogs: emails.data || [],
      usageEvents: events.data || [],
      proWaitlist: waitlist.data || [],
      accountActions: adminActions.data || [],
    },
    { headers: CORS_HEADERS }
  );
});

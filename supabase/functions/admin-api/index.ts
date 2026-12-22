/**
 * Supabase Edge Function: admin-api
 *
 * Endpoints protegidos para o Backoffice e Painel Administrativo:
 * - GET  /v1/admin/dashboard
 * - POST /v1/admin/extend-subscription
 * - POST /v1/admin/change-role
 * - POST /v1/admin/revoke-pro
 * - POST /v1/admin/mark-refunded
 * - GET  /v1/admin/analytics-summary
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { fetchAll } from '../_shared/fetch-all.ts';

/** Corpo JSON como objeto; null se inválido (vira 400, não 500). */
async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/** Só as mensagens dos nossos RAISE EXCEPTION (P0001) vão ao cliente; o resto fica no log. */
function rpcErrorMessage(error: { code?: string; message: string }): string {
  if (error.code === 'P0001') return error.message;
  console.error('admin-api: falha no RPC', error.code, error.message);
  return 'Não foi possível concluir a operação.';
}

serveWithAlerts('admin-api', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, OPTIONS',
    'authorization, x-client-info, apikey, content-type'
  );
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Token inválido ou expirado.' }, { status: 401, headers: CORS_HEADERS });
  }
  const user = { id: auth.profile.id };

  // O papel vem do perfil no banco, nunca de claims do token.
  if (auth.profile.role !== 'admin') {
    return Response.json(
      { error: 'Acesso negado: privilégios de administrador requeridos.' },
      { status: 403, headers: CORS_HEADERS }
    );
  }

  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const url = new URL(req.url);

  // 1. Dashboard: lista perfis, pedidos e logs de auditoria com projeção enxuta e agregação SQL
  if (url.pathname.endsWith('/dashboard') && req.method === 'GET') {
    const [profiles, orders, { data: auditLogs }, { data: extras, error: extrasError }] =
      await Promise.all([
        fetchAll((from, to) =>
          adminClient
            .from('profiles')
            .select(
              'id, email, display_name, avatar_url, plan_tier, subscription_status, payment_method, card_brand, card_last4, subscription_period_end, cancel_at_period_end, role, created_at'
            )
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to)
        ),
        fetchAll((from, to) =>
          adminClient
            .from('billing_orders')
            .select(
              'id, user_id, plan_id, amount_cents, fee_cents, payment_method, status, created_at, paid_at, coupon_code, discount_cents, campaign_tag'
            )
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to)
        ),
        adminClient
          .from('admin_audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        adminClient.rpc('admin_dashboard_extras'),
      ]);

    if (extrasError) {
      console.error('admin-api: falha ao agregar metadados do dashboard', extrasError.message);
      return Response.json(
        { error: 'Falha ao carregar o dashboard.' },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    const parsedExtras = (extras ?? {}) as {
      cancelReasons?: Record<string, number>;
      syncMeta?: Record<string, { lastSyncedAt?: string | null; storageUsageKb?: number }>;
    };
    const cancelReasons: Record<string, number> = parsedExtras.cancelReasons ?? {};
    const syncMeta = parsedExtras.syncMeta ?? {};
    const lastSyncedAt: Record<string, string> = {};
    for (const [userId, meta] of Object.entries(syncMeta)) {
      if (meta?.lastSyncedAt) lastSyncedAt[userId] = meta.lastSyncedAt;
    }

    return Response.json(
      {
        profiles,
        orders,
        auditLogs: auditLogs || [],
        cancelReasons,
        syncMeta,
        lastSyncedAt,
      },
      { headers: CORS_HEADERS }
    );
  }

  // 2. Extensão / Concessão manual de assinatura
  if (url.pathname.endsWith('/extend-subscription') && req.method === 'POST') {
    const body = await readJsonObject(req);
    if (!body) {
      return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const { userId, days, reason } = body;
    if (!userId || !days || !reason) {
      return Response.json({ error: 'Parâmetros incompletos.' }, { status: 400, headers: CORS_HEADERS });
    }

    const { error: rpcError } = await adminClient.rpc('admin_extend_subscription', {
      p_admin_id: user.id,
      p_target_user_id: userId,
      p_days: Number(days),
      p_reason: String(reason),
    });

    if (rpcError) {
      return Response.json({ error: rpcErrorMessage(rpcError) }, { status: 400, headers: CORS_HEADERS });
    }

    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  // 3. Alteração de Role (Promoção para Mentor ou Admin)
  if (url.pathname.endsWith('/change-role') && req.method === 'POST') {
    const body = await readJsonObject(req);
    if (!body) {
      return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const { userId, newRole, reason } = body;
    if (!userId || !newRole || !reason) {
      return Response.json({ error: 'Parâmetros incompletos.' }, { status: 400, headers: CORS_HEADERS });
    }

    const { error: rpcError } = await adminClient.rpc('admin_change_role', {
      p_admin_id: user.id,
      p_target_user_id: userId,
      p_new_role: String(newRole),
      p_reason: String(reason),
    });

    if (rpcError) {
      return Response.json({ error: rpcErrorMessage(rpcError) }, { status: 400, headers: CORS_HEADERS });
    }

    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  // 3a. Tira o Pro concedido (cortesia, teste): volta ao Free na hora e grava na auditoria.
  if (url.pathname.endsWith('/revoke-pro') && req.method === 'POST') {
    const body = await readJsonObject(req);
    if (!body) {
      return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!userId || !reason) {
      return Response.json({ error: 'Parâmetros incompletos.' }, { status: 400, headers: CORS_HEADERS });
    }
    const nowIso = new Date().toISOString();
    const { data: previous } = await adminClient
      .from('profiles')
      .select('plan_tier, subscription_status, subscription_period_end')
      .eq('id', userId)
      .maybeSingle();
    if (!previous) {
      return Response.json({ error: 'Usuário não encontrado.' }, { status: 404, headers: CORS_HEADERS });
    }
    const { error: updateError } = await adminClient
      .from('profiles')
      .update({ plan_tier: 'free', subscription_status: 'inactive', subscription_period_end: nowIso, updated_at: nowIso })
      .eq('id', userId);
    if (updateError) {
      console.error('admin-api: falha ao tirar o Pro', updateError.message);
      return Response.json({ error: 'Não foi possível tirar o Pro.' }, { status: 500, headers: CORS_HEADERS });
    }
    await adminClient.from('admin_audit_logs').insert({
      admin_user_id: user.id,
      target_user_id: userId,
      action: 'pro_revoked',
      reason,
      metadata: {
        previous_plan: previous.plan_tier,
        previous_status: previous.subscription_status,
        previous_end: previous.subscription_period_end,
      },
    });
    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  // Pedido já estornado no painel da AbacatePay: marca REFUNDED e devolve a conta ao Free.
  if (url.pathname.endsWith('/mark-refunded') && req.method === 'POST') {
    const body = await readJsonObject(req);
    if (!body) {
      return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const { orderId, reason } = body;
    if (!orderId || !reason) {
      return Response.json({ error: 'Parâmetros incompletos.' }, { status: 400, headers: CORS_HEADERS });
    }

    const { data: result, error: rpcError } = await adminClient.rpc('admin_mark_order_refunded', {
      p_admin_id: user.id,
      p_order_id: String(orderId),
      p_reason: String(reason),
    });
    if (rpcError) {
      return Response.json({ error: rpcErrorMessage(rpcError) }, { status: 400, headers: CORS_HEADERS });
    }

    return Response.json({ ok: true, result }, { headers: CORS_HEADERS });
  }

  // 3b. Criação administrativa de cupom de campanha / parceria
  if (url.pathname.endsWith('/create-coupon') && req.method === 'POST') {
    const body = await readJsonObject(req);
    if (!body) {
      return Response.json({ error: 'JSON inválido.' }, { status: 400, headers: CORS_HEADERS });
    }
    const rawCode = String(body.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    const discountKind = body.discountKind === 'FIXED' ? 'FIXED' : 'PERCENTAGE';
    const discountValue = Math.round(Number(body.discountValue) || 0);
    const maxRedeems = body.maxRedeems !== undefined ? Math.round(Number(body.maxRedeems)) : -1;
    const campaignTag = body.campaignTag ? String(body.campaignTag).trim().slice(0, 80) : null;
    const expiresAt = body.expiresAt ? String(body.expiresAt).trim() : null;

    if (!/^[A-Z0-9_-]{3,32}$/.test(rawCode) || discountValue <= 0) {
      return Response.json({ error: 'Código ou valor de desconto inválido.' }, { status: 400, headers: CORS_HEADERS });
    }

    const { data: created, error: insertError } = await adminClient
      .from('promo_coupons')
      .insert({
        code: rawCode,
        discount_kind: discountKind,
        discount_value: discountValue,
        max_redeems: Number.isFinite(maxRedeems) ? maxRedeems : -1,
        campaign_tag: campaignTag,
        expires_at: expiresAt,
        active: true,
      })
      .select('*')
      .single();

    if (insertError) {
      return Response.json({ error: insertError.message || 'Falha ao criar cupom.' }, { status: 400, headers: CORS_HEADERS });
    }

    await adminClient.from('admin_audit_logs').insert({
      admin_user_id: user.id,
      action: 'create_coupon',
      reason: campaignTag || 'Campanha promocional',
      metadata: { code: rawCode, discountKind, discountValue, maxRedeems },
    });

    return Response.json({ ok: true, coupon: created }, { headers: CORS_HEADERS });
  }

  // 4. Resumo de Analytics de Uso e Estudo Agregado (/analytics.html)
  // Saúde dos dados: nuvens que encolheram e eventos de proteção da sincronização.
  if (url.pathname.endsWith('/data-health') && req.method === 'GET') {
    const { data, error } = await adminClient.rpc('admin_data_health');
    if (error) {
      console.error('admin-api: falha na saúde dos dados', error.message);
      return Response.json({ error: 'Falha ao carregar a saúde dos dados.' }, { status: 500, headers: CORS_HEADERS });
    }
    return Response.json(data ?? { shrunkAccounts: [], events: {} }, { headers: CORS_HEADERS });
  }

  if (url.pathname.endsWith('/analytics-summary') && req.method === 'GET') {
    const [
      { data: dailyRows, error: dailyError },
      { data: eventsRows, error: eventsError },
      { data: summary, error: summaryError },
    ] = await Promise.all([
      adminClient
        .from('daily_product_metrics')
        .select('*')
        .order('metric_date', { ascending: false })
        .limit(30),
      adminClient
        .from('app_usage_events')
        .select('feature_key, user_id')
        .not('feature_key', 'is', null)
        .gte('occurred_on', new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10))
        .limit(5000),
      adminClient.rpc('admin_usage_summary'),
    ]);
    const queryError = dailyError || eventsError || summaryError;
    if (queryError) {
      // Sem dados reais o portal não deve mostrar números inventados.
      console.error('admin-api: falha no resumo de analytics', queryError.message);
      return Response.json({ error: 'Falha ao carregar o resumo.' }, { status: 500, headers: CORS_HEADERS });
    }

    const rows = (dailyRows || []).reverse();
    const referenceDate =
      rows.length > 0
        ? String(rows[rows.length - 1].metric_date)
        : new Date().toISOString().slice(0, 10);

    const dailyUsage = rows.map(r => ({
      date: String(r.metric_date),
      dau: Number(r.dau || 0),
      sessionsCount: Number(r.sessions_count || 0),
      newSignups: Number(r.new_signups || 0),
      freeToProConversions: Number(r.free_to_pro_conversions || 0),
    }));

    const dailyStudy = rows.map(r => ({
      date: String(r.metric_date),
      totalMinutes: Number(r.total_study_minutes || 0),
      questionsSolved: Number(r.questions_solved || 0),
      correctAnswers: Number(r.correct_answers || 0),
      reviewsCompleted: Number(r.reviews_completed || 0),
      activeStudents: Number(r.active_students || 0),
    }));

    const featureMap = new Map<string, { users: Set<string>; events: number }>();
    for (const ev of eventsRows || []) {
      const key = String(ev.feature_key || '');
      if (!key) continue;
      const entry = featureMap.get(key) || { users: new Set<string>(), events: 0 };
      if (ev.user_id) entry.users.add(String(ev.user_id));
      entry.events += 1;
      featureMap.set(key, entry);
    }

    const featureUsage = Array.from(featureMap.entries()).map(([featureKey, stats]) => ({
      featureKey,
      label: featureKey,
      usersCount: stats.users.size,
      eventsCount: stats.events,
    }));

    return Response.json(
      {
        referenceDate,
        wau: Number(summary?.wau ?? 0),
        mau: Number(summary?.mau ?? 0),
        retention: summary?.retention ?? { d1Pct: 0, d7Pct: 0, d30Pct: 0 },
        dailyUsage,
        dailyStudy,
        featureUsage,
        funnelSteps: summary?.funnelSteps ?? [],
        // Matérias não saem do aparelho (local-first): não há o que agregar no servidor.
        topSubjects: [],
        avgStreakDays: Number(summary?.avgStreakDays ?? 0),
      },
      { headers: CORS_HEADERS }
    );
  }

  return Response.json({ error: 'Endpoint não encontrado.' }, { status: 404, headers: CORS_HEADERS });
});

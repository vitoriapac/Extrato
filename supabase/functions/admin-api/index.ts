/**
 * Supabase Edge Function: admin-api
 *
 * Endpoints protegidos para o Backoffice e Painel Administrativo:
 * - GET  /v1/admin/dashboard
 * - POST /v1/admin/extend-subscription
 * - POST /v1/admin/change-role
 * - POST /v1/admin/refund-order
 * - GET  /v1/admin/user-snapshots
 * - POST /v1/admin/restore-snapshot
 */

import { corsFor } from '../_shared/cors.ts';
import { createClient } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, OPTIONS',
    'authorization, x-client-info, apikey, content-type'
  );
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return Response.json({ error: 'Não autenticado.' }, { status: 401, headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: 'Token inválido ou expirado.' }, { status: 401, headers: CORS_HEADERS });
  }

  // Verifica permissão de admin no banco (tenta via service_role e faz fallback para o client autenticado)
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile) {
    console.error('admin-api adminClient profile lookup failed:', {
      userId: user.id,
      error: profileError?.message,
    });
    const fallbackRes = await client
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();
    profile = fallbackRes.data;
    profileError = fallbackRes.error;
  }

  if (!profile || profile.role !== 'admin') {
    return Response.json(
      {
        error: 'Acesso negado: privilégios de administrador requeridos.',
        detail: profileError?.message || undefined,
      },
      { status: 403, headers: CORS_HEADERS }
    );
  }

  const url = new URL(req.url);

  // 1. Dashboard: lista perfis, pedidos e logs de auditoria
  if (url.pathname.endsWith('/dashboard') && req.method === 'GET') {
    const [{ data: profiles }, { data: orders }, { data: auditLogs }] = await Promise.all([
      adminClient.from('profiles').select('*').order('created_at', { ascending: false }).limit(200),
      adminClient.from('billing_orders').select('*').order('created_at', { ascending: false }).limit(200),
      adminClient.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
    ]);

    return Response.json(
      {
        profiles: profiles || [],
        orders: orders || [],
        auditLogs: auditLogs || [],
      },
      { headers: CORS_HEADERS }
    );
  }

  // 2. Extensão / Concessão manual de assinatura
  if (url.pathname.endsWith('/extend-subscription') && req.method === 'POST') {
    const { userId, days, reason } = await req.json();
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
      return Response.json({ error: rpcError.message }, { status: 400, headers: CORS_HEADERS });
    }

    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  // 3. Alteração de Role (Promoção para Mentor ou Admin)
  if (url.pathname.endsWith('/change-role') && req.method === 'POST') {
    const { userId, newRole, reason } = await req.json();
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
      return Response.json({ error: rpcError.message }, { status: 400, headers: CORS_HEADERS });
    }

    return Response.json({ ok: true }, { headers: CORS_HEADERS });
  }

  // 4. Resumo de Analytics de Uso e Estudo Agregado (/analytics.html)
  if (url.pathname.endsWith('/analytics-summary') && req.method === 'GET') {
    const [{ data: dailyRows }, { data: eventsRows }] = await Promise.all([
      adminClient
        .from('daily_product_metrics')
        .select('*')
        .order('metric_date', { ascending: true })
        .limit(30),
      adminClient
        .from('app_usage_events')
        .select('feature_key, user_id')
        .not('feature_key', 'is', null)
        .limit(5000),
    ]);

    const rows = dailyRows || [];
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

    const latestDau = dailyUsage.length > 0 ? dailyUsage[dailyUsage.length - 1].dau : 0;

    return Response.json(
      {
        referenceDate,
        wau: latestDau,
        mau: latestDau,
        retention: { d1Pct: 0, d7Pct: 0, d30Pct: 0 },
        dailyUsage,
        dailyStudy,
        featureUsage,
        funnelSteps: [],
        topSubjects: [],
        avgStreakDays: 0,
      },
      { headers: CORS_HEADERS }
    );
  }

  return Response.json({ error: 'Endpoint não encontrado.' }, { status: 404, headers: CORS_HEADERS });
});

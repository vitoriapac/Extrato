/**
 * Supabase Edge Function: subscription-manage
 *
 * Autoatendimento do assinante no cartão recorrente:
 * - cancel_auto_renew: desativa renovação automática mantendo o acesso até subscription_period_end
 * - pause_auto_renew: pausa a próxima renovação por 30 dias mantendo acesso até o fim do período atual
 */

import { sendOpsAlert, serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { cancelProviderSubscription } from '../_shared/abacatepay-v2.ts';

const VALID_ACTIONS = new Set(['cancel_auto_renew', 'pause_auto_renew']);
const VALID_REASONS = new Set(['price', 'not_using', 'missing_feature', 'passed_exam', 'other']);

serveWithAlerts('subscription-manage', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'POST, OPTIONS',
    'authorization, x-client-info, apikey, content-type'
  );
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') {
    return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: CORS_HEADERS });
  }

  const auth = await authenticateRequest(req);
  if (!auth) {
    return Response.json({ error: 'Sessão inválida.' }, { status: 401, headers: CORS_HEADERS });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: unknown;
    reasonCode?: unknown;
  };
  const action = typeof body.action === 'string' && VALID_ACTIONS.has(body.action) ? body.action : '';
  if (!action) {
    return Response.json({ error: 'Ação inválida.' }, { status: 400, headers: CORS_HEADERS });
  }

  const reasonCode =
    typeof body.reasonCode === 'string' && VALID_REASONS.has(body.reasonCode)
      ? body.reasonCode
      : null;

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const { data: profileRow, error: fetchError } = await admin
    .from('profiles')
    .select('id, plan_tier, subscription_status, payment_method, auto_renew, provider_subscription_id')
    .eq('id', auth.profile.id)
    .maybeSingle();

  if (fetchError || !profileRow) {
    return Response.json(
      { error: 'Não foi possível localizar sua assinatura agora.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  if (
    (profileRow.plan_tier !== 'pro' && profileRow.plan_tier !== 'mentor') ||
    (!profileRow.auto_renew && profileRow.payment_method !== 'card')
  ) {
    return Response.json(
      { error: 'Nenhuma renovação automática ativa encontrada para esta conta.' },
      { status: 409, headers: CORS_HEADERS }
    );
  }

  const abacateApiKey = Deno.env.get('ABACATEPAY_API_KEY') ?? '';
  if (profileRow.provider_subscription_id && abacateApiKey) {
    const providerResult = await cancelProviderSubscription({
      apiKey: abacateApiKey,
      subscriptionId: profileRow.provider_subscription_id,
    });
    if (!providerResult.ok) {
      console.warn('subscription-manage: falha ao cancelar no provedor', providerResult.error);
      await sendOpsAlert(
        'subscription-manage',
        502,
        `Usuário ${auth.profile.id} solicitou ${action} (${reasonCode || 'sem motivo'}), erro provedor: ${providerResult.error}`
      );
    }
  }

  const now = new Date();
  const pausedUntil =
    action === 'pause_auto_renew'
      ? new Date(now.getTime() + 30 * 86_400_000).toISOString()
      : null;

  const { error: updateError } = await admin
    .from('profiles')
    .update({
      auto_renew: false,
      cancel_at_period_end: true,
      subscription_paused_until: pausedUntil,
      updated_at: now.toISOString(),
    })
    .eq('id', auth.profile.id);

  if (updateError) {
    console.error('subscription-manage: falha ao atualizar perfil', updateError.message);
    return Response.json(
      { error: 'Não foi possível atualizar a renovação agora.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      ok: true,
      action,
      autoRenew: false,
      cancelAtPeriodEnd: true,
      subscriptionPausedUntil: pausedUntil,
      ...(reasonCode ? { reasonCode } : {}),
    },
    { headers: CORS_HEADERS }
  );
});

/**
 * Supabase Edge Function: subscription-manage
 *
 * Autoatendimento do assinante:
 * - cancel_auto_renew: desativa renovação automática mantendo o acesso até subscription_period_end
 * - pause_auto_renew: pausa a próxima renovação por 30 dias mantendo acesso até o fim do período atual
 * - claim_retention_discount: gera cupom pessoal único de 20% de desconto (RET20...) válido por 7 dias
 */

import { sendOpsAlert, serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { createClient } from '../_shared/supabase.ts';
import { cancelProviderSubscription } from '../_shared/abacatepay-v2.ts';
import { sendRenewalCanceledEmail, sendUserEmailOnce } from '../_shared/user-email.ts';
import { buildRenewalPausedEmail } from '../_shared/weekly-digest.ts';

const VALID_ACTIONS = new Set(['cancel_auto_renew', 'pause_auto_renew', 'claim_retention_discount']);
const VALID_REASONS = new Set(['price', 'not_using', 'missing_feature', 'passed_exam', 'other']);
const RETENTION_COOLDOWN_MS = 180 * 86_400_000;
const RETENTION_VALIDITY_MS = 7 * 86_400_000;

function generateRetentionCouponCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `RET20${hex}`;
}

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

  const isPaidTier = profileRow.plan_tier === 'pro' || profileRow.plan_tier === 'mentor';
  if (!isPaidTier) {
    return Response.json(
      { error: 'Nenhuma assinatura Pro ativa encontrada para esta conta.' },
      { status: 409, headers: CORS_HEADERS }
    );
  }

  const now = new Date();

  // Resgate do desconto de retenção de 20% dependendo do motivo informado.
  if (action === 'claim_retention_discount') {
    const cooldownSince = new Date(now.getTime() - RETENTION_COOLDOWN_MS).toISOString();
    const { data: recentClaims } = await admin
      .from('cancellation_events')
      .select('id, offer_coupon_code')
      .eq('user_id', auth.profile.id)
      .eq('action_taken', 'claim_retention_discount')
      .gte('created_at', cooldownSince)
      .limit(1);

    if (recentClaims && recentClaims.length > 0) {
      return Response.json(
        { error: 'Um desconto de retenção já foi emitido recentemente para esta conta.' },
        { status: 409, headers: CORS_HEADERS }
      );
    }

    const couponCode = generateRetentionCouponCode();
    const expiresAt = new Date(now.getTime() + RETENTION_VALIDITY_MS).toISOString();

    const { error: couponErr } = await admin.from('promo_coupons').insert({
      code: couponCode,
      discount_kind: 'PERCENTAGE',
      discount_value: 20,
      max_redeems: 1,
      restricted_user_id: auth.profile.id,
      campaign_tag: 'retention_20',
      active: true,
      expires_at: expiresAt,
    });
    if (couponErr) {
      console.error('subscription-manage: falha ao criar cupom de retenção', couponErr.message);
      return Response.json(
        { error: 'Não foi possível gerar seu cupom agora.' },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    await admin.from('cancellation_events').insert({
      user_id: auth.profile.id,
      reason_code: reasonCode,
      action_taken: 'claim_retention_discount',
      offer_coupon_code: couponCode,
    });

    return Response.json(
      {
        ok: true,
        action,
        couponCode,
        discountPercent: 20,
        expiresAt,
      },
      { headers: CORS_HEADERS }
    );
  }

  if (!profileRow.auto_renew && profileRow.payment_method !== 'card') {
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

  await admin.from('cancellation_events').insert({
    user_id: auth.profile.id,
    reason_code: reasonCode,
    action_taken: action,
  });
  if (action === 'cancel_auto_renew') await sendRenewalCanceledEmail(admin, auth.profile.id);
  if (action === 'pause_auto_renew') {
    await sendUserEmailOnce(admin, auth.profile.id, 'subscription_paused', profile => ({
      key: `renewal-paused-${auth.profile.id}-${(pausedUntil ?? '').slice(0, 10)}`,
      content: buildRenewalPausedEmail(profile.display_name, profile.subscription_period_end, pausedUntil),
    }));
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

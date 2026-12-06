/**
 * Supabase Edge Function: abacatepay-checkout
 *
 * Gera um checkout (ou assinatura recorrente mensal no cartão) na API v2 da AbacatePay
 * e valida/aplica cupons promocionais ou de retenção (20% OFF).
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { MAX_CHECKOUT_BODY_BYTES } from '../_shared/request-validation.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { parseCardPaymentsEnabled, validateCheckoutEligibility } from '../_shared/billing-guards.ts';
import { createClient } from '../_shared/supabase.ts';
import {
  createProCheckout,
  ensureProviderCoupon,
  PRO_PRODUCTS,
  type ProPlanKey,
} from '../_shared/abacatepay-v2.ts';
import { normalizeCouponCode, validateCouponRecord } from '../_shared/coupons.ts';

function resolvePlanKey(rawPlanId: unknown): ProPlanKey {
  if (rawPlanId === 'pro_monthly') return 'pro_monthly';
  if (rawPlanId === 'pro_semiannual') return 'pro_semiannual';
  return 'pro_annual';
}

serveWithAlerts('abacatepay-checkout', async (req: Request) => {
  const CORS_HEADERS = corsFor(
    req,
    'GET, POST, OPTIONS',
    'authorization, x-client-info, apikey, content-type'
  );
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers: CORS_HEADERS });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'GET' && req.method !== 'POST') return fail('Método não permitido.', 405);

  const auth = await authenticateRequest(req);
  if (!auth) return fail('Sessão inválida.', 401);
  const user = { id: auth.profile.id };

  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  // Prévia autenticada do desconto antes de abrir o checkout.
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const code = normalizeCouponCode(url.searchParams.get('validateCoupon'));
    if (!code) {
      return Response.json({ valid: false, error: 'Informe um código de cupom válido.' }, { headers: CORS_HEADERS });
    }
    const planKey = resolvePlanKey(url.searchParams.get('planId'));
    const plan = PRO_PRODUCTS[planKey];
    const { data: couponRow } = await supabaseAdmin
      .from('promo_coupons')
      .select('code, discount_kind, discount_value, max_redeems, redeems_count, applicable_plans, restricted_user_id, campaign_tag, active, expires_at')
      .eq('code', code)
      .maybeSingle();

    const validation = validateCouponRecord({
      record: couponRow,
      planId: planKey,
      basePriceCents: plan.priceCents,
      userId: user.id,
    });
    if (!validation.ok) {
      return Response.json({ valid: false, error: validation.error }, { headers: CORS_HEADERS });
    }
    return Response.json(
      {
        valid: true,
        couponCode: validation.code,
        discountKind: validation.discountKind,
        discountValue: validation.discountValue,
        campaignTag: validation.campaignTag,
        originalPriceCents: validation.pricing.originalPriceCents,
        discountCents: validation.pricing.discountCents,
        finalAmountCents: validation.pricing.finalAmountCents,
      },
      { headers: CORS_HEADERS }
    );
  }

  const abacateApiKey = Deno.env.get('ABACATEPAY_API_KEY');
  const appBaseUrl = Deno.env.get('APP_BASE_URL');

  if (!abacateApiKey || !appBaseUrl) {
    console.error('checkout: ABACATEPAY_API_KEY ou APP_BASE_URL ausente');
    return fail('Serviço indisponível.', 500);
  }

  let body: Record<string, unknown> | null;
  try {
    if (Number(req.headers.get('content-length') ?? 0) > MAX_CHECKOUT_BODY_BYTES) {
      return fail('Corpo grande demais.', 413);
    }
    const raw = await req.text();
    if (raw.length > MAX_CHECKOUT_BODY_BYTES) return fail('Corpo grande demais.', 413);
    body = JSON.parse(raw);
  } catch {
    return fail('Requisição inválida.', 400);
  }
  const planKey = resolvePlanKey(body?.planId);
  const plan = PRO_PRODUCTS[planKey];
  const paymentMethod: 'pix' | 'card' = body?.paymentMethod === 'card' ? 'card' : 'pix';
  const intent = body?.intent === 'update_payment_method' ? 'update_payment_method' : 'subscribe';

  const eligibility = validateCheckoutEligibility({
    paymentMethod,
    cardPaymentsEnabled: parseCardPaymentsEnabled(Deno.env.get('CARD_PAYMENTS_ENABLED')),
    profile: auth.profile,
    intent,
  });
  if (!eligibility.ok) return fail(eligibility.error, eligibility.status);
  const maxInstallments = planKey === 'pro_annual' ? 12 : planKey === 'pro_semiannual' ? 6 : 1;
  const installments =
    paymentMethod === 'card' && maxInstallments > 1
      ? Math.min(maxInstallments, Math.max(1, Number(body?.installments) || maxInstallments))
      : 1;
  const rawReferral = typeof body?.referralCode === 'string'
    ? body.referralCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    : '';
  const referredByCode = /^[A-Z0-9]{6,12}$/.test(rawReferral) ? rawReferral : null;

  const requestedCouponCode = body?.couponCode ? normalizeCouponCode(body.couponCode) : null;
  if (body?.couponCode && !requestedCouponCode) {
    return fail('Código de cupom inválido.', 400);
  }

  let appliedCoupon: {
    code: string;
    discountKind: 'PERCENTAGE' | 'FIXED';
    discountValue: number;
    maxRedeems?: number | null;
    campaignTag: string | null;
    discountCents: number;
    finalAmountCents: number;
  } | null = null;

  if (requestedCouponCode) {
    const { data: couponRow, error: couponErr } = await supabaseAdmin
      .from('promo_coupons')
      .select('code, discount_kind, discount_value, max_redeems, redeems_count, applicable_plans, restricted_user_id, campaign_tag, active, expires_at')
      .eq('code', requestedCouponCode)
      .maybeSingle();
    if (couponErr) {
      console.error('checkout: falha ao consultar cupom', couponErr.message);
      return fail('Falha interna.', 500);
    }
    const validation = validateCouponRecord({
      record: couponRow,
      planId: planKey,
      basePriceCents: plan.priceCents,
      userId: user.id,
    });
    if (!validation.ok) return fail(validation.error, 400);
    appliedCoupon = {
      code: validation.code,
      discountKind: validation.discountKind,
      discountValue: validation.discountValue,
      maxRedeems: couponRow?.max_redeems ?? -1,
      campaignTag: validation.campaignTag,
      discountCents: validation.pricing.discountCents,
      finalAmountCents: validation.pricing.finalAmountCents,
    };
  }

  // Rate limit: um pedido PENDING nos últimos 60 s bloqueia novo checkout.
  const since = new Date(Date.now() - 60_000).toISOString();
  const { data: recent, error: recentError } = await supabaseAdmin
    .from('billing_orders')
    .select('id')
    .eq('user_id', user.id)
    .eq('status', 'PENDING')
    .gte('created_at', since)
    .limit(1);
  if (recentError) {
    console.error('checkout: falha ao consultar pedidos recentes', recentError.message);
    return fail('Falha interna.', 500);
  }
  if (recent && recent.length > 0) return fail('Aguarde um minuto para gerar outro checkout.', 429);

  let billingData: { id: string; url: string; subscriptionId?: string };
  try {
    if (appliedCoupon) {
      await ensureProviderCoupon({
        apiKey: abacateApiKey,
        code: appliedCoupon.code,
        discountKind: appliedCoupon.discountKind,
        discountValue: appliedCoupon.discountValue,
        maxRedeems: typeof appliedCoupon.maxRedeems === 'number' ? appliedCoupon.maxRedeems : -1,
        notes: appliedCoupon.campaignTag || undefined,
      });
    }
    billingData = await createProCheckout({
      apiKey: abacateApiKey,
      planKey,
      paymentMethod,
      installments,
      appBaseUrl,
      ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      metadata: {
        userId: user.id,
        planId: planKey,
        paymentMethod,
        installments,
        intent,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code, campaignTag: appliedCoupon.campaignTag } : {}),
      },
    });
  } catch (err) {
    console.error('checkout: AbacatePay v2 falhou', err instanceof Error ? err.message : err);
    return fail('Falha ao criar a cobrança.', 502);
  }

  const orderAmountCents = appliedCoupon ? appliedCoupon.finalAmountCents : plan.priceCents;

  const { error: insertError } = await supabaseAdmin.from('billing_orders').insert({
    user_id: user.id,
    provider_billing_id: billingData.id,
    ...(billingData.subscriptionId ? { provider_subscription_id: billingData.subscriptionId } : {}),
    plan_id: planKey,
    payment_method: paymentMethod,
    installments,
    amount_cents: orderAmountCents,
    ...(appliedCoupon
      ? {
          coupon_code: appliedCoupon.code,
          discount_cents: appliedCoupon.discountCents,
          ...(appliedCoupon.campaignTag ? { campaign_tag: appliedCoupon.campaignTag } : {}),
        }
      : {}),
    status: 'PENDING',
    checkout_url: billingData.url,
    ...(referredByCode ? { referred_by_code: referredByCode } : {}),
  });
  if (insertError) {
    console.error('checkout: falha ao registrar pedido', billingData.id, insertError.message);
    return fail('Falha ao registrar o pedido.', 500);
  }

  return Response.json(
    {
      billingId: billingData.id,
      checkoutUrl: billingData.url,
      paymentMethod,
      installments,
      amountCents: orderAmountCents,
      ...(appliedCoupon
        ? { couponCode: appliedCoupon.code, discountCents: appliedCoupon.discountCents }
        : {}),
    },
    { headers: CORS_HEADERS }
  );
});

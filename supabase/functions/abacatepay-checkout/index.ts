/**
 * Supabase Edge Function: abacatepay-checkout
 *
 * Gera um checkout na API v2 da AbacatePay (https://api.abacatepay.com/v2/checkouts/create)
 * para o Plano Pro Mensal (R$ 19,90 = 1990 centavos) ou Anual (R$ 178,80 = 17880 centavos).
 * A chave precisa ser v2 (chaves v1 recebem "API key version mismatch").
 */

import { serveWithAlerts } from '../_shared/ops-alert.ts';
import { corsFor } from '../_shared/cors.ts';
import { MAX_CHECKOUT_BODY_BYTES } from '../_shared/request-validation.ts';
import { authenticateRequest } from '../_shared/auth.ts';
import { parseCardPaymentsEnabled, validateCheckoutEligibility } from '../_shared/billing-guards.ts';
import { createClient } from '../_shared/supabase.ts';
import { createProCheckout, PRO_PRODUCTS } from '../_shared/abacatepay-v2.ts';

serveWithAlerts('abacatepay-checkout', async (req: Request) => {
  const CORS_HEADERS = corsFor(req, 'POST, OPTIONS', 'authorization, x-client-info, apikey, content-type');
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers: CORS_HEADERS });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') return fail('Método não permitido.', 405);

  const abacateApiKey = Deno.env.get('ABACATEPAY_API_KEY');
  const appBaseUrl = Deno.env.get('APP_BASE_URL');

  if (!abacateApiKey || !appBaseUrl) {
    console.error('checkout: ABACATEPAY_API_KEY ou APP_BASE_URL ausente');
    return fail('Serviço indisponível.', 500);
  }

  // Também garante o perfil, que billing_orders.user_id referencia.
  const auth = await authenticateRequest(req);
  if (!auth) return fail('Sessão inválida.', 401);
  const user = { id: auth.profile.id };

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
  const planKey: 'pro_monthly' | 'pro_semiannual' | 'pro_annual' =
    body?.planId === 'pro_monthly'
      ? 'pro_monthly'
      : body?.planId === 'pro_semiannual'
        ? 'pro_semiannual'
        : 'pro_annual';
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


  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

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

  // A v2 não recebe dados do cliente no checkout: a página da AbacatePay os pede ao pagador.
  let billingData: { id: string; url: string; subscriptionId?: string };
  try {
    billingData = await createProCheckout({
      apiKey: abacateApiKey,
      planKey,
      paymentMethod,
      installments,
      appBaseUrl,
      metadata: { userId: user.id, planId: planKey, paymentMethod, installments, intent },
    });
  } catch (err) {
    console.error('checkout: AbacatePay v2 falhou', err instanceof Error ? err.message : err);
    return fail('Falha ao criar a cobrança.', 502);
  }

  // Sem pedido registrado o webhook não casa o pagamento: falha aqui, não devolve o checkout.
  const { error: insertError } = await supabaseAdmin.from('billing_orders').insert({
    user_id: user.id,
    provider_billing_id: billingData.id,
    ...(billingData.subscriptionId ? { provider_subscription_id: billingData.subscriptionId } : {}),
    plan_id: planKey,
    payment_method: paymentMethod,
    installments,
    amount_cents: plan.priceCents,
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
    },
    { headers: CORS_HEADERS }
  );
});

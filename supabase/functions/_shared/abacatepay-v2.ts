/**
 * Checkout na API v2 da AbacatePay (https://docs.abacatepay.com/pages/payment/create).
 * Na v2 o checkout só aceita produtos já cadastrados (`items: [{ id: 'prod_…', quantity }]`):
 * cada plano Pro vira um produto, encontrado pelo externalId ou criado no primeiro uso.
 * Puro (fetch injetável), testável sob Node.
 */

export const ABACATEPAY_V2_URL = 'https://api.abacatepay.com/v2';

export const PRO_PRODUCTS = {
  pro_monthly: {
    externalId: 'extrato_pro_monthly',
    name: 'Extrato de Estudos Pro — Mensal (31 dias)',
    priceCents: 1990,
  },
  pro_semiannual: {
    externalId: 'extrato_pro_semiannual',
    name: 'Extrato de Estudos Pro — Semestral (183 dias)',
    priceCents: 9990,
  },
  pro_annual: {
    externalId: 'extrato_pro_annual',
    name: 'Extrato de Estudos Pro — Anual (366 dias)',
    priceCents: 17880,
  },
} as const;

export type ProPlanKey = keyof typeof PRO_PRODUCTS;

const MONTHLY_SUBSCRIPTION_PRODUCT = {
  externalId: 'extrato_pro_monthly_sub',
  name: 'Extrato de Estudos Pro — Assinatura Mensal',
  priceCents: 1990,
  frequency: { cycle: 'MONTHLY' as const },
};

type Fetch = typeof fetch;
type Envelope<T> = { data?: T; error?: string | null; success?: boolean };
type Product = { id?: string; price?: number; status?: string };

const productIdCache = new Map<string, string>();
const syncedCouponCache = new Set<string>();

async function call<T>(fetchImpl: Fetch, apiKey: string, path: string, init: RequestInit = {}) {
  const response = await fetchImpl(`${ABACATEPAY_V2_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  });
  const body = (await response.json().catch(() => ({}))) as Envelope<T>;
  return { ok: response.ok && body.success !== false, status: response.status, body };
}

/** Id `prod_…` do produto do plano. Recusa produto com preço diferente do catálogo. */
export async function resolveProductId(
  planKey: ProPlanKey,
  apiKey: string,
  fetchImpl: Fetch = fetch,
  recurring = false
): Promise<string> {
  const plan =
    recurring && planKey === 'pro_monthly' ? MONTHLY_SUBSCRIPTION_PRODUCT : PRO_PRODUCTS[planKey];
  const cached = productIdCache.get(plan.externalId);
  if (cached) return cached;

  const accept = (product: Product | undefined): string => {
    if (!product?.id) throw new Error(`produto ${plan.externalId} sem id`);
    if (product.price !== plan.priceCents) {
      throw new Error(`produto ${plan.externalId} com preço ${product.price}, esperado ${plan.priceCents}`);
    }
    productIdCache.set(plan.externalId, product.id);
    return product.id;
  };

  const listed = await call<Product[]>(
    fetchImpl,
    apiKey,
    `/products/list?externalId=${encodeURIComponent(plan.externalId)}`
  );
  if (!listed.ok) throw new Error(`listar produtos: HTTP ${listed.status} ${listed.body.error ?? ''}`);
  const existing = (listed.body.data ?? []).find(p => p.status !== 'INACTIVE' && p.status !== 'ARCHIVED');
  if (existing) return accept(existing);

  const created = await call<Product>(fetchImpl, apiKey, '/products/create', {
    method: 'POST',
    body: JSON.stringify({
      externalId: plan.externalId,
      name: plan.name,
      price: plan.priceCents,
      currency: 'BRL',
      ...(recurring && planKey === 'pro_monthly' ? { frequency: MONTHLY_SUBSCRIPTION_PRODUCT.frequency } : {}),
    }),
  });
  if (!created.ok) throw new Error(`criar produto: HTTP ${created.status} ${created.body.error ?? ''}`);
  return accept(created.body.data);
}

export function buildCheckoutBody(params: {
  productId: string;
  paymentMethod: 'pix' | 'card';
  installments: number;
  appBaseUrl: string;
  planKey: ProPlanKey;
  metadata: Record<string, unknown>;
  couponCode?: string;
}) {
  const { productId, paymentMethod, installments, appBaseUrl, planKey, metadata, couponCode } = params;
  const maxAllowed = planKey === 'pro_annual' ? 12 : planKey === 'pro_semiannual' ? 6 : 1;
  return {
    items: [{ id: productId, quantity: 1 }],
    methods: paymentMethod === 'card' ? ['CARD'] : ['PIX'],
    ...(paymentMethod === 'card'
      ? { card: { maxInstallments: Math.min(maxAllowed, Math.max(1, installments)) } }
      : {}),
    ...(couponCode ? { coupons: [couponCode] } : {}),
    returnUrl: appBaseUrl,
    completionUrl: `${appBaseUrl}?checkout=success&plan=${planKey}&method=${paymentMethod}`,
    metadata,
  };
}

export function buildRecurringSubscriptionBody(params: {
  productId: string;
  appBaseUrl: string;
  planKey: ProPlanKey;
  metadata: Record<string, unknown>;
  couponCode?: string;
}) {
  const { productId, appBaseUrl, planKey, metadata, couponCode } = params;
  return {
    items: [{ id: productId, quantity: 1 }],
    methods: ['CARD'],
    ...(couponCode ? { coupons: [couponCode] } : {}),
    returnUrl: appBaseUrl,
    completionUrl: `${appBaseUrl}?checkout=success&plan=${planKey}&method=card`,
    metadata,
  };
}

/** Garante a existência do cupom na AbacatePay v2 antes do checkout. */
export async function ensureProviderCoupon(params: {
  apiKey: string;
  code: string;
  discountKind: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  maxRedeems?: number;
  notes?: string;
  fetchImpl?: Fetch;
}): Promise<string> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const code = params.code.trim().toUpperCase();
  if (syncedCouponCache.has(code)) return code;

  const existing = await call<{ id?: string; code?: string }>(
    fetchImpl,
    params.apiKey,
    `/coupons/get?id=${encodeURIComponent(code)}`
  );
  if (existing.ok && existing.body.data) {
    syncedCouponCache.add(code);
    return code;
  }

  const created = await call<{ id?: string; code?: string }>(fetchImpl, params.apiKey, '/coupons/create', {
    method: 'POST',
    body: JSON.stringify({
      code,
      discountKind: params.discountKind,
      discount: params.discountValue,
      maxRedeems: typeof params.maxRedeems === 'number' ? params.maxRedeems : -1,
      ...(params.notes ? { notes: params.notes } : {}),
    }),
  });
  if (!created.ok) {
    throw new Error(`criar cupom: HTTP ${created.status} ${created.body.error ?? ''}`.trim());
  }
  syncedCouponCache.add(code);
  return code;
}

/** Cria o checkout (ou assinatura recorrente para mensal no cartão) e devolve `{ id, url, subscriptionId? }`. */
export async function createProCheckout(params: {
  apiKey: string;
  planKey: ProPlanKey;
  paymentMethod: 'pix' | 'card';
  installments: number;
  appBaseUrl: string;
  metadata: Record<string, unknown>;
  couponCode?: string;
  fetchImpl?: Fetch;
}): Promise<{ id: string; url: string; subscriptionId?: string }> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const isRecurringMonthlyCard = params.paymentMethod === 'card' && params.planKey === 'pro_monthly';
  const productId = await resolveProductId(
    params.planKey,
    params.apiKey,
    fetchImpl,
    isRecurringMonthlyCard
  );
  const endpoint = isRecurringMonthlyCard ? '/subscriptions/create' : '/checkouts/create';
  const body = isRecurringMonthlyCard
    ? buildRecurringSubscriptionBody({ ...params, productId })
    : buildCheckoutBody({ ...params, productId });

  const created = await call<{ id?: string; url?: string; checkoutUrl?: string; subscriptionId?: string }>(
    fetchImpl,
    params.apiKey,
    endpoint,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
  const data = created.body.data;
  const url = data?.url ?? data?.checkoutUrl;
  if (!created.ok || !data?.id || !url) {
    throw new Error(`criar checkout: HTTP ${created.status} ${created.body.error ?? 'sem id/url'}`);
  }
  return {
    id: data.id,
    url,
    ...(isRecurringMonthlyCard ? { subscriptionId: data.subscriptionId ?? data.id } : {}),
  };
}

/** Cancela a renovação automática de uma assinatura recorrente na AbacatePay v2. */
export async function cancelProviderSubscription(params: {
  apiKey: string;
  subscriptionId: string;
  fetchImpl?: Fetch;
}): Promise<{ ok: boolean; error?: string }> {
  if (!params.apiKey || !params.subscriptionId) {
    return { ok: false, error: 'Assinatura sem identificador externo.' };
  }
  const fetchImpl = params.fetchImpl ?? fetch;
  const res = await call<Record<string, unknown>>(fetchImpl, params.apiKey, '/subscriptions/cancel', {
    method: 'POST',
    body: JSON.stringify({ id: params.subscriptionId }),
  });
  if (!res.ok) {
    return {
      ok: false,
      error: `Cancelar assinatura: HTTP ${res.status} ${res.body.error ?? ''}`.trim(),
    };
  }
  return { ok: true };
}

/** Só para testes: limpa o cache de produtos e cupons. */
export function resetProductCache(): void {
  productIdCache.clear();
  syncedCouponCache.clear();
}

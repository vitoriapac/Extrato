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
  pro_annual: {
    externalId: 'extrato_pro_annual',
    name: 'Extrato de Estudos Pro — Anual (366 dias)',
    priceCents: 17880,
  },
} as const;

export type ProPlanKey = keyof typeof PRO_PRODUCTS;

type Fetch = typeof fetch;
type Envelope<T> = { data?: T; error?: string | null; success?: boolean };
type Product = { id?: string; price?: number; status?: string };

const productIdCache = new Map<string, string>();

async function call<T>(fetchImpl: Fetch, apiKey: string, path: string, init: RequestInit = {}) {
  const response = await fetchImpl(`${ABACATEPAY_V2_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  });
  const body = (await response.json().catch(() => ({}))) as Envelope<T>;
  return { ok: response.ok && body.success !== false, status: response.status, body };
}

/** Id `prod_…` do produto do plano. Recusa produto com preço diferente do catálogo. */
export async function resolveProductId(planKey: ProPlanKey, apiKey: string, fetchImpl: Fetch = fetch): Promise<string> {
  const plan = PRO_PRODUCTS[planKey];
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
}) {
  const { productId, paymentMethod, installments, appBaseUrl, planKey, metadata } = params;
  return {
    items: [{ id: productId, quantity: 1 }],
    // shortcut: cartão sai como cobrança única (parcelada no anual); o mensal recorrente no
    // cartão exige /v2/subscriptions/create. Implementar quando a AbacatePay liberar o cartão.
    methods: paymentMethod === 'card' ? ['CARD'] : ['PIX'],
    ...(paymentMethod === 'card' ? { card: { maxInstallments: Math.min(12, Math.max(1, installments)) } } : {}),
    returnUrl: appBaseUrl,
    completionUrl: `${appBaseUrl}?checkout=success&plan=${planKey}&method=${paymentMethod}`,
    metadata,
  };
}

/** Cria o checkout e devolve `{ id: 'bill_…', url }`. */
export async function createProCheckout(params: {
  apiKey: string;
  planKey: ProPlanKey;
  paymentMethod: 'pix' | 'card';
  installments: number;
  appBaseUrl: string;
  metadata: Record<string, unknown>;
  fetchImpl?: Fetch;
}): Promise<{ id: string; url: string }> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const productId = await resolveProductId(params.planKey, params.apiKey, fetchImpl);
  const created = await call<{ id?: string; url?: string }>(fetchImpl, params.apiKey, '/checkouts/create', {
    method: 'POST',
    body: JSON.stringify(buildCheckoutBody({ ...params, productId })),
  });
  const data = created.body.data;
  if (!created.ok || !data?.id || !data?.url) {
    throw new Error(`criar checkout: HTTP ${created.status} ${created.body.error ?? 'sem id/url'}`);
  }
  return { id: data.id, url: data.url };
}

/** Só para testes: limpa o cache de produtos. */
export function resetProductCache(): void {
  productIdCache.clear();
}

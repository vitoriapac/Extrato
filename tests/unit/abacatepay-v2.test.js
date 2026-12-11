import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PRO_PRODUCTS,
  buildCheckoutBody,
  buildRecurringSubscriptionBody,
  cancelProviderSubscription,
  createProCheckout,
  ensureProviderCoupon,
  resetProductCache,
} from '../../supabase/functions/_shared/abacatepay-v2.ts';

test('PRO_PRODUCTS inclui mensal, semestral (183d) e anual (366d) com parcelas coerentes', () => {
  assert.equal(PRO_PRODUCTS.pro_monthly.priceCents, 1990);
  assert.equal(PRO_PRODUCTS.pro_semiannual.priceCents, 9990);
  assert.equal(PRO_PRODUCTS.pro_annual.priceCents, 17880);

  const semiannualCard = buildCheckoutBody({
    productId: 'prod_sem',
    paymentMethod: 'card',
    installments: 12, // deve limitar a 6x no semestral
    appBaseUrl: 'https://extratoestudos.com.br/app',
    planKey: 'pro_semiannual',
    metadata: { planId: 'pro_semiannual' },
  });
  assert.deepEqual(semiannualCard.methods, ['CARD']);
  assert.deepEqual(semiannualCard.card, { maxInstallments: 6 });

  const annualCard = buildCheckoutBody({
    productId: 'prod_ann',
    paymentMethod: 'card',
    installments: 12,
    appBaseUrl: 'https://extratoestudos.com.br/app',
    planKey: 'pro_annual',
    metadata: { planId: 'pro_annual' },
  });
  assert.deepEqual(annualCard.card, { maxInstallments: 12 });
});

test('createProCheckout cria assinatura recorrente em /subscriptions/create para mensal no cartão', async () => {
  /** @type {Array<{ url: string; body: any }>} */
  const calls = [];
  const fakeFetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), body });
    if (String(url).includes('/products/list')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [{ id: 'prod_sub_mensal', price: 1990, status: 'ACTIVE' }],
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: { id: 'sub_mensal_1', url: 'https://pay.abacatepay.com/sub_1' },
      }),
      { status: 200 }
    );
  };

  const result = await createProCheckout({
    apiKey: 'key_test',
    planKey: 'pro_monthly',
    paymentMethod: 'card',
    installments: 1,
    appBaseUrl: 'https://extratoestudos.com.br/app',
    metadata: { userId: 'u1' },
    fetchImpl: /** @type {any} */ (fakeFetch),
  });

  assert.equal(result.id, 'sub_mensal_1');
  assert.equal(result.subscriptionId, 'sub_mensal_1');
  assert.equal(result.url, 'https://pay.abacatepay.com/sub_1');
  assert.ok(calls.some(c => c.url.endsWith('/subscriptions/create')));

  const subBody = buildRecurringSubscriptionBody({
    productId: 'prod_sub_mensal',
    appBaseUrl: 'https://extratoestudos.com.br/app',
    planKey: 'pro_monthly',
    metadata: {},
  });
  assert.deepEqual(subBody.methods, ['CARD']);
});

test('cancelProviderSubscription envia POST para /subscriptions/cancel e valida parâmetros', async () => {
  const missing = await cancelProviderSubscription({ apiKey: '', subscriptionId: 'sub_1' });
  assert.equal(missing.ok, false);

  let calledUrl = '';
  let calledBody = '';
  const ok = await cancelProviderSubscription({
    apiKey: 'key_test',
    subscriptionId: 'sub_42',
    fetchImpl: /** @type {any} */ (
      async (url, init) => {
        calledUrl = String(url);
        calledBody = String(init?.body || '');
        return new Response(JSON.stringify({ success: true, data: { status: 'CANCELLED' } }), {
          status: 200,
        });
      }
    ),
  });
  assert.equal(ok.ok, true);
  assert.ok(calledUrl.endsWith('/subscriptions/cancel'));
  assert.equal(calledBody, JSON.stringify({ id: 'sub_42' }));
});

test('ensureProviderCoupon cria cupom na AbacatePay e buildCheckoutBody inclui coupons quando informado', async () => {
  resetProductCache();
  const calls = [];
  const code = await ensureProviderCoupon({
    apiKey: 'key_test',
    code: 'ret20test',
    discountKind: 'PERCENTAGE',
    discountValue: 20,
    maxRedeems: 1,
    notes: 'retention_20',
    fetchImpl: /** @type {any} */ (
      async (url, init) => {
        calls.push({ url: String(url), method: init?.method || 'GET', body: init?.body || null });
        if (String(url).includes('/coupons/get')) {
          return new Response(JSON.stringify({ success: false, error: 'not found' }), {
            status: 404,
          });
        }
        return new Response(
          JSON.stringify({ success: true, data: { id: 'RET20TEST', code: 'RET20TEST' } }),
          {
            status: 200,
          }
        );
      }
    ),
  });
  assert.equal(code, 'RET20TEST');
  assert.ok(calls.some(c => c.url.endsWith('/coupons/create')));

  const withCoupon = buildCheckoutBody({
    productId: 'prod_ann',
    paymentMethod: 'pix',
    installments: 1,
    appBaseUrl: 'https://extratoestudos.com.br/app',
    planKey: 'pro_annual',
    metadata: {},
    couponCode: 'RET20TEST',
  });
  assert.deepEqual(withCoupon.coupons, ['RET20TEST']);
});

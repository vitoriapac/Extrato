import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkOrder,
  parseBillingPaid,
  parseBillingWebhookEvent,
  safeEqual,
} from '../../supabase/functions/_shared/webhook-logic.ts';

test('safeEqual: iguais, diferentes, tamanhos distintos e vazios', async () => {
  assert.equal(await safeEqual('segredo', 'segredo'), true);
  assert.equal(await safeEqual('segredo', 'segredO'), false);
  assert.equal(await safeEqual('seg', 'segredo'), false);
  assert.equal(await safeEqual(null, 'segredo'), false);
  assert.equal(await safeEqual('', ''), false);
});

test('parseBillingPaid: evento válido, formatos e inválidos', () => {
  assert.deepEqual(
    parseBillingPaid({ event: 'billing.paid', data: { billing: { id: 'b1', amount: 1990 } } }),
    { billingId: 'b1', paidCents: 1990 }
  );
  assert.deepEqual(parseBillingPaid({ event: 'billing.paid', data: { id: 'b2' } }), {
    billingId: 'b2',
    paidCents: null,
  });
  assert.equal(parseBillingPaid({ event: 'billing.created', data: { id: 'b' } }), null);
  assert.equal(parseBillingPaid({ event: 'billing.paid', data: {} }), null);
  assert.equal(parseBillingPaid(null), null);
});

test('checkOrder: sem pedido, replay, valor divergente e caso feliz', () => {
  const o = status => ({ id: '1', status, amount_cents: 1990 });
  assert.equal(checkOrder(null, 1990), 'no_order');
  assert.equal(checkOrder(o('PAID'), 1990), 'already_paid');
  assert.equal(checkOrder(o('EXPIRED'), 1990), 'not_pending');
  assert.equal(checkOrder(o('PENDING'), 100), 'amount_mismatch');
  assert.equal(checkOrder(o('PENDING'), null), 'amount_mismatch');
  assert.equal(checkOrder(o('PENDING'), 1990), 'ok');
});

test('parseBillingWebhookEvent: eventos do ciclo de vida de cartão e PIX', () => {
  // 1. Pagamento via Cartão com metadados e taxa
  const cardPaid = parseBillingWebhookEvent({
    event: 'billing.paid',
    data: {
      billing: {
        id: 'bill_card_1',
        amount: 17880,
        fee: 536,
        paymentMethod: 'card',
        card: {
          brand: 'visa',
          last4: '1234',
        },
      },
    },
  });
  assert.deepEqual(cardPaid, {
    type: 'paid',
    billingId: 'bill_card_1',
    paidCents: 17880,
    feeCents: 536,
    paymentMethod: 'card',
    cardBrand: 'visa',
    cardLast4: '1234',
  });

  // 2. Falha de renovação do cartão (past_due)
  const pastDue = parseBillingWebhookEvent({
    event: 'billing.overdue',
    data: {
      id: 'bill_fail_2',
      failureReason: 'Cartão sem limite disponível',
    },
  });
  assert.deepEqual(pastDue, {
    type: 'past_due',
    billingId: 'bill_fail_2',
    failureReason: 'Cartão sem limite disponível',
  });

  // 3. Cancelamento da recorrência
  const canceled = parseBillingWebhookEvent({
    event: 'subscription.canceled',
    data: { id: 'bill_sub_3' },
  });
  assert.deepEqual(canceled, {
    type: 'canceled',
    billingId: 'bill_sub_3',
  });

  // 4. Estorno / Chargeback
  const refunded = parseBillingWebhookEvent({
    event: 'billing.refunded',
    data: { id: 'bill_ref_4' },
  });
  assert.deepEqual(refunded, {
    type: 'refunded',
    billingId: 'bill_ref_4',
  });

  // Disputa aberta não revoga: só o estorno confirmado (billing.refunded) revoga.
  assert.deepEqual(
    parseBillingWebhookEvent({ event: 'charge.dispute.created', data: { id: 'bill_dis_5' } }),
    { type: 'disputed', billingId: 'bill_dis_5' }
  );
});

test('parseBillingWebhookEvent: eventos da API v2 (checkout e assinatura)', () => {
  const checkout = {
    id: 'bill_abc',
    amount: 1990,
    paidAmount: 1990,
    platformFee: 80,
    frequency: 'SUBSCRIPTION',
  };

  assert.deepEqual(
    parseBillingWebhookEvent({
      id: 'evt_1',
      event: 'checkout.completed',
      apiVersion: 2,
      data: {
        checkout,
        payerInformation: { method: 'CARD', CARD: { number: '4242', brand: 'Visa' } },
      },
    }),
    {
      type: 'paid',
      billingId: 'bill_abc',
      paidCents: 1990,
      feeCents: 80,
      paymentMethod: 'card',
      cardBrand: 'visa',
      cardLast4: '4242',
    }
  );
  assert.equal(
    /** @type {any} */ (
      parseBillingWebhookEvent({
        event: 'checkout.completed',
        data: { checkout, payerInformation: { method: 'PIX' } },
      })
    ).paymentMethod,
    'pix'
  );

  // Renovação: mesmo checkout, pagamento novo por ciclo + id de assinatura preservado
  assert.deepEqual(
    parseBillingWebhookEvent({
      event: 'subscription.renewed',
      data: { subscription: { id: 'subs_1' }, checkout, payment: { id: 'card_ciclo2' } },
    }),
    { type: 'renewed', billingId: 'bill_abc', paymentId: 'card_ciclo2', subscriptionId: 'subs_1' }
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'subscription.renewed', data: { checkout, payment: {} } }),
    null,
    'renovação sem id de pagamento não tem como ser idempotente'
  );

  assert.equal(
    parseBillingWebhookEvent({ event: 'subscription.payment_failed', data: { checkout } }).type,
    'past_due'
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'subscription.cancelled', data: { checkout } }).type,
    'canceled'
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'checkout.refunded', data: { checkout } }).type,
    'refunded'
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'checkout.disputed', data: { checkout } }).type,
    'disputed'
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'subscription.completed', data: { checkout } }),
    null,
    '1º pagamento já vem por checkout.completed'
  );
  assert.equal(
    parseBillingWebhookEvent({ event: 'checkout.completed', data: { checkout: {} } }),
    null
  );
});

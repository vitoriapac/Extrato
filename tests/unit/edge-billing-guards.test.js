import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRACE_PERIOD_MS,
  RENEWAL_WINDOW_MS,
  isPaidSyncAllowed,
  parseCardPaymentsEnabled,
  validateCheckoutEligibility,
} from '../../supabase/functions/_shared/billing-guards.ts';

const NOW_MS = Date.parse('2026-12-05T12:00:00.000Z');
const isoAt = offsetMs => new Date(NOW_MS + offsetMs).toISOString();

test('parseCardPaymentsEnabled: padrão conservador false e aceita somente true explícito', () => {
  assert.equal(parseCardPaymentsEnabled(undefined), false);
  assert.equal(parseCardPaymentsEnabled(''), false);
  assert.equal(parseCardPaymentsEnabled('false'), false);
  assert.equal(parseCardPaymentsEnabled('0'), false);
  assert.equal(parseCardPaymentsEnabled('1'), false);
  assert.equal(parseCardPaymentsEnabled('true'), true);
  assert.equal(parseCardPaymentsEnabled('  TRUE '), true);
});

test('isPaidSyncAllowed: active, trialing e janela de carência de 3 dias para past_due', () => {
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'free', subscriptionStatus: 'active', subscriptionPeriodEnd: isoAt(86_400_000) },
      NOW_MS
    ),
    false
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: null },
      NOW_MS
    ),
    true
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'mentor', subscriptionStatus: 'trialing', subscriptionPeriodEnd: isoAt(60_000) },
      NOW_MS
    ),
    true
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: isoAt(-1) },
      NOW_MS
    ),
    false
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: 'data-invalida' },
      NOW_MS
    ),
    false
  );

  // past_due dentro de 3 dias mantém sync; no limite exato ou após, bloqueia.
  assert.equal(
    isPaidSyncAllowed(
      {
        planTier: 'pro',
        subscriptionStatus: 'past_due',
        subscriptionPeriodEnd: isoAt(-(GRACE_PERIOD_MS - 1_000)),
      },
      NOW_MS
    ),
    true
  );
  assert.equal(
    isPaidSyncAllowed(
      {
        planTier: 'pro',
        subscriptionStatus: 'past_due',
        subscriptionPeriodEnd: isoAt(-GRACE_PERIOD_MS),
      },
      NOW_MS
    ),
    false
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'pro', subscriptionStatus: 'past_due', subscriptionPeriodEnd: null },
      NOW_MS
    ),
    false
  );
  assert.equal(
    isPaidSyncAllowed(
      { planTier: 'pro', subscriptionStatus: 'canceled', subscriptionPeriodEnd: isoAt(86_400_000) },
      NOW_MS
    ),
    false
  );
});

test('validateCheckoutEligibility: bloqueia cartão desabilitado e checkout duplicado de Pro ativo', () => {
  const freeProfile = {
    planTier: 'free',
    subscriptionStatus: 'inactive',
    subscriptionPeriodEnd: null,
  };

  const blockedCard = validateCheckoutEligibility({
    paymentMethod: 'card',
    cardPaymentsEnabled: false,
    profile: freeProfile,
    nowMs: NOW_MS,
  });
  assert.equal(blockedCard.ok, false);
  assert.equal(blockedCard.status, 400);

  assert.deepEqual(
    validateCheckoutEligibility({
      paymentMethod: 'card',
      cardPaymentsEnabled: true,
      profile: freeProfile,
      nowMs: NOW_MS,
    }),
    { ok: true }
  );

  // Pro ativo com mais de 7 dias restantes não gera nova cobrança acidental.
  const activeLong = validateCheckoutEligibility({
    paymentMethod: 'pix',
    cardPaymentsEnabled: false,
    profile: {
      planTier: 'pro',
      subscriptionStatus: 'active',
      subscriptionPeriodEnd: isoAt(RENEWAL_WINDOW_MS + 60_000),
    },
    nowMs: NOW_MS,
  });
  assert.equal(activeLong.ok, false);
  assert.equal(activeLong.status, 409);

  // Pro ativo sem data de expiração também bloqueia duplicata.
  const activeEndless = validateCheckoutEligibility({
    paymentMethod: 'pix',
    cardPaymentsEnabled: false,
    profile: { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: null },
    nowMs: NOW_MS,
  });
  assert.equal(activeEndless.ok, false);
  assert.equal(activeEndless.status, 409);

  // Dentro da janela de renovação (<= 7 dias), trial ou past_due: permite checkout PIX.
  assert.deepEqual(
    validateCheckoutEligibility({
      paymentMethod: 'pix',
      cardPaymentsEnabled: false,
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'active',
        subscriptionPeriodEnd: isoAt(RENEWAL_WINDOW_MS),
      },
      nowMs: NOW_MS,
    }),
    { ok: true }
  );
  assert.deepEqual(
    validateCheckoutEligibility({
      paymentMethod: 'pix',
      cardPaymentsEnabled: false,
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'trialing',
        subscriptionPeriodEnd: isoAt(20 * 86_400_000),
      },
      nowMs: NOW_MS,
    }),
    { ok: true }
  );
  assert.deepEqual(
    validateCheckoutEligibility({
      paymentMethod: 'pix',
      cardPaymentsEnabled: false,
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'past_due',
        subscriptionPeriodEnd: isoAt(-86_400_000),
      },
      nowMs: NOW_MS,
    }),
    { ok: true }
  );

  // Troca de método/cartão para assinante ativo com cartão permite checkout mesmo > 7d antes do vencimento.
  assert.deepEqual(
    validateCheckoutEligibility({
      paymentMethod: 'card',
      cardPaymentsEnabled: true,
      intent: 'update_payment_method',
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'active',
        paymentMethod: 'card',
        subscriptionPeriodEnd: isoAt(RENEWAL_WINDOW_MS + 20 * 86_400_000),
      },
      nowMs: NOW_MS,
    }),
    { ok: true }
  );
});

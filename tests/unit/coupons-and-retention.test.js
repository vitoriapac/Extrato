import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateDiscountedPriceCents,
  normalizeCouponCode,
  validateCouponRecord,
} from '../../src/domain/billing/coupons.js';
import { recommendBillingCycleForExam } from '../../src/domain/billing/paywall-context.js';
import { buildReferralShareMessage } from '../../src/domain/billing/referral.js';
import {
  RETENTION_DISCOUNT_PERCENT,
  resolveCancellationRetentionOffer,
} from '../../src/domain/billing/retention-offers.js';
import { buildWeeklyDigest } from '../../supabase/functions/_shared/weekly-digest.ts';

test('recommendBillingCycleForExam destaca Mensal na reta final, Semestral entre 75-200d e Anual acima disso', () => {
  const shortTerm = recommendBillingCycleForExam({
    examDateIso: '2026-12-31',
    todayIso: '2026-12-06',
  });
  assert.equal(shortTerm.recommendedCycle, 'monthly');
  assert.equal(shortTerm.daysUntilExam, 25);
  assert.equal(shortTerm.reasonBadge, 'Reta final');

  const mediumTerm = recommendBillingCycleForExam({
    examDateIso: '2027-04-15',
    todayIso: '2026-12-06',
  });
  assert.equal(mediumTerm.recommendedCycle, 'semiannual');
  assert.equal(mediumTerm.daysUntilExam, 130);
  assert.equal(mediumTerm.reasonBadge, 'Ideal até sua prova');
  assert.match(mediumTerm.reasonNote || '', /130 dias/);

  const longTerm = recommendBillingCycleForExam({
    examDateIso: '2027-10-15',
    todayIso: '2026-12-06',
  });
  assert.equal(longTerm.recommendedCycle, 'annual');

  const noExam = recommendBillingCycleForExam({ examDateIso: null, todayIso: '2026-12-06' });
  assert.equal(noExam.recommendedCycle, 'annual');
  assert.equal(noExam.daysUntilExam, null);
});

test('cupons: normalização, piso de R$ 1,00 e validação de expiração/uso/usuário/plano', () => {
  assert.equal(normalizeCouponCode(' ret20_abcd '), 'RET20_ABCD');
  assert.equal(normalizeCouponCode('ab'), null);

  const pct = calculateDiscountedPriceCents(9990, 'PERCENTAGE', 20);
  assert.equal(pct.discountCents, 1998);
  assert.equal(pct.finalAmountCents, 7992);

  const floorPct = calculateDiscountedPriceCents(120, 'PERCENTAGE', 90);
  assert.equal(floorPct.finalAmountCents, 100);

  const now = Date.parse('2026-12-06T12:00:00Z');
  const valid = validateCouponRecord({
    record: {
      code: 'RET20ABCD',
      discount_kind: 'PERCENTAGE',
      discount_value: 20,
      max_redeems: 1,
      redeems_count: 0,
      restricted_user_id: 'u1',
      applicable_plans: ['pro_semiannual', 'pro_annual'],
      active: true,
      expires_at: '2026-12-13T12:00:00Z',
    },
    planId: 'pro_annual',
    basePriceCents: 17880,
    userId: 'u1',
    nowMs: now,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.pricing.discountCents, 3576);
    assert.equal(valid.pricing.finalAmountCents, 14304);
  }

  const wrongUser = validateCouponRecord({
    record: {
      code: 'RET20ABCD',
      discount_kind: 'PERCENTAGE',
      discount_value: 20,
      restricted_user_id: 'u1',
      active: true,
    },
    planId: 'pro_annual',
    basePriceCents: 17880,
    userId: 'u2',
    nowMs: now,
  });
  assert.equal(wrongUser.ok, false);

  const exhausted = validateCouponRecord({
    record: {
      code: 'EDITAL30',
      discount_kind: 'PERCENTAGE',
      discount_value: 30,
      max_redeems: 5,
      redeems_count: 5,
      active: true,
    },
    planId: 'pro_monthly',
    basePriceCents: 1990,
    userId: 'u1',
    nowMs: now,
  });
  assert.equal(exhausted.ok, false);
});

test('retenção orientada ao motivo oferece 20% de desconto ou pausa conforme o motivo', () => {
  for (const code of /** @type {const} */ (['price', 'missing_feature', 'other'])) {
    const offer = resolveCancellationRetentionOffer(code, { canPauseAutoRenew: true });
    assert.ok(offer);
    assert.equal(offer.kind, 'discount_20');
    assert.equal(offer.discountPercent, RETENTION_DISCOUNT_PERCENT);
    assert.match(offer.headline, /20%/);
  }

  const notUsing = resolveCancellationRetentionOffer('not_using', { canPauseAutoRenew: true });
  assert.ok(notUsing);
  assert.equal(notUsing.kind, 'pause_30d');
  assert.equal(notUsing.secondaryDiscountPercent, 20);

  const passed = resolveCancellationRetentionOffer('passed_exam', { canPauseAutoRenew: true });
  assert.ok(passed);
  assert.equal(passed.kind, 'congrats_no_pressure');
  assert.equal(passed.discountPercent, null);

  const degraded = resolveCancellationRetentionOffer('price', {
    alreadyUsedRetentionDiscount: true,
    canPauseAutoRenew: true,
  });
  assert.ok(degraded);
  assert.equal(degraded.kind, 'pause_30d');
});

test('resumo semanal enriquecido e mensagem pronta de indicação para WhatsApp sem emojis', () => {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const email = buildWeeklyDigest('Maria', {
    periodLabel: '30/11 a 06/12',
    totalMinutes: 480,
    activeDaysCount: 5,
    sessionsCount: 9,
    questionsTotal: 150,
    questionsCorrect: 120,
    streakDays: 5,
    dueReviewsCount: 6,
  });
  assert.match(email.text, /5 de 7 dias \(71% de constância\)/);
  assert.match(email.text, /sequência de 5 dias/);
  assert.match(email.text, /6 pendentes\./);
  assert.equal(emojiRegex.test(email.text + email.html), false);
  const single = buildWeeklyDigest('Maria', {
    totalMinutes: 30,
    activeDaysCount: 1,
    sessionsCount: 1,
    dueReviewsCount: 1,
  });
  assert.match(single.text, /1 sessão\./);
  assert.match(single.text, /1 pendente\./);

  const msg = buildReferralShareMessage('https://extratoestudos.com.br/app?ref=MARIAB12');
  assert.match(msg, /\+30 dias extras no Pro/);
  assert.match(msg, /ref=MARIAB12/);
  assert.equal(emojiRegex.test(msg), false);
});

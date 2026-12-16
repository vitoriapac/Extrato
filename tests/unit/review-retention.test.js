import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeRetentionTarget,
  retentionIntervalFactor,
  scheduledReviewDays,
} from '../../src/domain/review-retention.js';
import { applyAdaptiveReviewRating } from '../../src/domain/reviews.js';
import { reviewErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import { ensureStateDefaultsWithDeps } from '../../src/state/ensure-state-defaults.js';

function normalize(metas) {
  /** @type {any} */
  let state = { metas };
  ensureStateDefaultsWithDeps({
    getState: () => state,
    setState: next => {
      state = next;
    },
    nowISO: () => '2026-12-16T00:00:00.000Z',
    todayISO: () => '2026-12-16',
    normalizeHistoryEvent: () => {},
    normalizeErrorBreakdown: () => {},
    refreshAllTopicReviewStats: () => {},
  });
  return state.metas;
}

test('meta de retenção: 90% não muda nada; 85% espaça e 95% aproxima', () => {
  assert.equal(retentionIntervalFactor(90), 1);
  assert.equal(retentionIntervalFactor(null), 1);
  assert.equal(normalizeRetentionTarget('95'), 95);
  assert.equal(normalizeRetentionTarget(70), 90);
  assert.equal(scheduledReviewDays(10, 90), 10);
  assert.equal(scheduledReviewDays(10, 85), 16);
  assert.equal(scheduledReviewDays(10, 95), 5);
  // Reaprendizagem de 1 dia e o teto de 365 dias continuam valendo.
  assert.equal(scheduledReviewDays(1, 85), 1);
  assert.equal(scheduledReviewDays(300, 85), 365);
});

test('revisão de tópico: a meta muda só a data; o intervalo-base do SM-2 não acumula o fator', () => {
  const base = { repetitions: 2, intervalDays: 6, easinessFactor: 2.5 };
  const normal = applyAdaptiveReviewRating(base, 'good', { reviewDate: '2026-12-16' });
  const relaxed = applyAdaptiveReviewRating(base, 'good', {
    reviewDate: '2026-12-16',
    retentionTarget: 85,
  });
  assert.equal(normal.intervalDays, relaxed.intervalDays);
  assert.equal(normal.nextReviewDate, '2026-12-31'); // 6 × 2,5 = 15 dias
  assert.equal(relaxed.nextReviewDate, '2027-01-10'); // 15 × 1,64 ≈ 25 dias
});

test('cartão do caderno de erros: mesma regra, e "Errei" volta em 1 dia com qualquer meta', () => {
  /** @type {any} */
  const card = {
    id: 'c1',
    status: 'reviewing',
    easeFactor: 2.5,
    intervalDays: 4,
    consecutiveSuccesses: 2,
    reviewCount: 2,
    nextReviewDate: '2026-12-16',
  };
  const strict = reviewErrorFlashcard(card, 'good', {
    todayDate: '2026-12-16',
    retentionTarget: 95,
  });
  const normal = reviewErrorFlashcard(card, 'good', { todayDate: '2026-12-16' });
  assert.equal(strict.intervalDays, normal.intervalDays);
  assert.ok(strict.nextReviewDate < normal.nextReviewDate);
  const again = reviewErrorFlashcard(card, 'again', {
    todayDate: '2026-12-16',
    retentionTarget: 85,
  });
  assert.equal(again.nextReviewDate, '2026-12-17');
});

test('estado: só 85 ou 95 ficam gravados; valor inválido ou 90 vira padrão', () => {
  for (const [input, expected] of [
    [85, 85],
    [95, 95],
    [90, null],
    [70, null],
    ['abc', null],
    [undefined, null],
  ]) {
    assert.equal(normalize({ retencaoAlvo: input }).retencaoAlvo, expected, `entrada ${input}`);
  }
});

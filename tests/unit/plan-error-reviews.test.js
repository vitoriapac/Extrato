import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { planErrorReviews } from '../../src/application/reviews/plan-error-reviews.js';
import { ErrorReviewAction } from '../../src/ui/tabs/questions/WeakTopics.js';
import { isEntitlementAllowed } from '../../src/application/billing/paywall-triggers.js';

const addDays = (iso, days) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

test('erros viram revisão: um tópico por dia a partir de amanhã, sem duplicar revisão pendente', () => {
  const planned = planErrorReviews({
    topics: [
      { topicId: 't1', subjectId: 's1', name: 'Crase', accuracy: 42.5 },
      { topicId: 't2', subjectId: 's1', name: 'Regência', accuracy: 50 },
      { topicId: 't3', subjectId: 's2', name: 'Juros', accuracy: 55 },
    ],
    reviews: [
      { topicId: 't2', status: 'Não iniciado' },
      { topicId: 't3', status: 'Concluído' },
    ],
    today: '2026-12-10',
    addDays,
  });
  assert.deepEqual(
    planned.map(item => [item.topicId, item.date]),
    [
      ['t1', '2026-12-11'],
      ['t3', '2026-12-12'],
    ]
  );
  assert.equal(planned[0].reason, 'Acerto de 42,5% nas questões');
});

test('erros viram revisão: botão com plural e exclusivo do Pro', () => {
  assert.match(
    renderToString(h(ErrorReviewAction, { count: 3, onSchedule: () => {} })),
    /Agendar revisão destes 3 tópicos/
  );
  assert.match(
    renderToString(h(ErrorReviewAction, { count: 1, onSchedule: () => {} })),
    /Agendar revisão deste tópico/
  );
  assert.equal(
    isEntitlementAllowed({ kind: 'error_review_plan', profile: null, isDemoMode: false }),
    false
  );
  assert.equal(
    isEntitlementAllowed({
      kind: 'error_review_plan',
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'active',
        subscriptionPeriodEnd: '2099-01-01T00:00:00Z',
      },
      isDemoMode: false,
    }),
    true
  );
});

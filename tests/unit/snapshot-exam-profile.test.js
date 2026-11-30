import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotExamProfileId } from '../../src/domain/exams/exam-scope.js';
import { createReadinessSnapshot } from '../../src/application/analytics/readiness-history.js';
import {
  buildDailyPlanProposal,
  applyDailyPlanProposal,
} from '../../src/application/planning/distribute-study-plan.js';
import { createWeeklyCloseSnapshot } from '../../src/application/analytics/weekly-close-snapshot.js';

const profiles = [{ id: 'a' }, { id: 'b' }];

test('snapshot sem examProfileId pertence a primeira prova; com o campo, a ele', () => {
  assert.equal(snapshotExamProfileId({}, profiles), 'a');
  assert.equal(snapshotExamProfileId({ examProfileId: null }, profiles), 'a');
  assert.equal(snapshotExamProfileId({ examProfileId: 'b' }, profiles), 'b');
  assert.equal(snapshotExamProfileId({}, []), null);
});

test('novos snapshots gravam examProfileId e o padrao e null', () => {
  const metrics = {
    coverage: { available: true, score: 60, confidence: 1 },
    mastery: { available: true, score: 50, confidence: 1 },
  };
  const model = {
    period: { start: '2026-09-01', end: '2026-09-07' },
    weeklyClose: { state: 'available', algorithmVersion: '2' },
  };
  assert.equal(
    createWeeklyCloseSnapshot(model, { id: 'w', examProfileId: 'b' }).examProfileId,
    'b'
  );
  assert.equal(createWeeklyCloseSnapshot(model, { id: 'w2' }).examProfileId, null);
  const base = { id: 'r', date: '2026-09-07', metrics };
  const readiness = createReadinessSnapshot({ ...base, examProfileId: 'b' });
  assert.ok(readiness);
  assert.equal(readiness.examProfileId, 'b');
  assert.equal(createReadinessSnapshot(base).examProfileId, null);
});

test('itens confirmados do plano semanal carregam a prova em foco', () => {
  const plan = { id: 'p', items: [{ id: 'a', topicId: 't1', minutes: 30 }] };
  const days = [{ date: '2026-11-06', availableMinutes: 60 }];
  for (const [examProfileId, expected] of [
    ['b', 'b'],
    [undefined, null],
  ]) {
    const proposal = buildDailyPlanProposal({
      studyPlan: plan,
      reserveRatio: 0,
      days,
      examProfileId,
    });
    const plans = [];
    applyDailyPlanProposal({
      dailyPlans: plans,
      proposal,
      operationId: 'op',
      now: '2026-11-06T12:00:00Z',
      idGenerator: prefix => prefix + '-1',
    });
    assert.equal(plans[0].items[0].executionSnapshot.examProfileId, expected);
  }
});

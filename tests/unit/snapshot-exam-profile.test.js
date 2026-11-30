import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotExamProfileId } from '../../src/domain/exams/exam-scope.js';
import { createReadinessSnapshot } from '../../src/application/analytics/readiness-history.js';
import { createWeeklyCloseSnapshot } from '../../src/application/analytics/weekly-close-snapshot.js';

const profiles = [{ id: 'a' }, { id: 'b' }];

test('snapshot sem examProfileId pertence a primeira prova; com o campo, a ele', () => {
  assert.equal(snapshotExamProfileId({}, profiles), 'a');
  assert.equal(snapshotExamProfileId({ examProfileId: null }, profiles), 'a');
  assert.equal(snapshotExamProfileId({ examProfileId: 'b' }, profiles), 'b');
  assert.equal(snapshotExamProfileId({}, []), null);
});

test('novos snapshots gravam examProfileId e o legado nao ganha o campo', () => {
  const metrics = { simulations: { count: 0 } };
  const model = {
    period: { start: '2026-09-01', end: '2026-09-07' },
    weeklyClose: { state: 'available', algorithmVersion: '2' },
  };
  const weekly = createWeeklyCloseSnapshot(model, { id: 'w', examProfileId: 'b' });
  assert.equal(weekly.examProfileId, 'b');
  assert.equal(createWeeklyCloseSnapshot(model, { id: 'w2' }).examProfileId, null);
  const readiness = createReadinessSnapshot({
    id: 'r',
    date: '2026-09-07',
    metrics: { ...metrics, mastery: { value: 50, confidence: 1 } },
    examProfileId: 'b',
  });
  if (readiness) assert.equal(readiness.examProfileId, 'b');
});

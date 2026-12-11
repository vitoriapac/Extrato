import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_OPEN_KEY,
  markFirstOpen,
  studySessionCompletedProperties,
} from '../../src/application/telemetry/first-session-timing.js';
import { getRetentionDates } from '../../src/application/analytics/get-weekly-share-card.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
  };
}

test('tempo até a 1ª sessão: carimbo único e só na primeira sessão', () => {
  const storage = memoryStorage();
  markFirstOpen(storage, 1_000_000);
  markFirstOpen(storage, 9_000_000);
  assert.equal(storage.getItem(FIRST_OPEN_KEY), '1000000');
  const session = { durationSeconds: 1500, questionsResolved: 12 };
  assert.deepEqual(studySessionCompletedProperties(session, true, storage, 1_600_000), {
    minutes: 25,
    questions: 12,
    secondsSinceFirstOpen: 600,
  });
  assert.deepEqual(studySessionCompletedProperties(session, false, storage, 1_600_000), {
    minutes: 25,
    questions: 12,
  });
  // Mais de um dia depois fica de fora (o banco recusaria).
  assert.equal(
    studySessionCompletedProperties(session, true, storage, 1_000_000 + 90_000_000)
      .secondsSinceFirstOpen,
    undefined
  );
  assert.equal(
    studySessionCompletedProperties(session, true, null).secondsSinceFirstOpen,
    undefined
  );
});

test('datas de retenção: último dia estudado e data da prova válidas', () => {
  const raw = JSON.stringify({
    studySessions: [{ date: '2026-11-30' }, { date: '2026-12-04T10:00' }, { date: 'x' }],
    examDate: '2027-03-01',
  });
  assert.deepEqual(getRetentionDates(raw), { lastStudyOn: '2026-12-04', examDate: '2027-03-01' });
  assert.deepEqual(getRetentionDates(JSON.stringify({ studySessions: [], examDate: '' })), {});
  assert.deepEqual(getRetentionDates('{quebrado'), {});
  assert.deepEqual(getRetentionDates(null), {});
});

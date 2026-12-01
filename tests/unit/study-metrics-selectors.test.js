import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudyMetricsSelectors } from '../../src/application/selectors/study-metrics-selectors.js';

function selectors() {
  const events = [
    { topicId: 't1', date: '2026-11-30' },
    { topicId: 't2', date: '2026-11-30' },
  ];
  return createStudyMetricsSelectors(
    /** @type {any} */ ({
      getState: () => ({}),
      todayISO: () => '2026-11-30',
      addDays: iso => iso,
      activeTopics: () => [],
      topicHistoryService: { list: () => events, eventLocalDate: e => e.date },
    })
  );
}

test('uniqueTopicsCompletedBetween sem filtro devolve o mesmo que antes', () => {
  const s = selectors();
  assert.equal(s.uniqueTopicsCompletedBetween('2026-11-01', '2026-11-30'), 2);
  assert.equal(s.uniqueTopicsCompletedBetween('2026-11-01', '2026-11-30', new Set(['t1'])), 1);
});

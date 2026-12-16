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

test('refreshTopicReviewStats conta só revisões concluídas e guarda a mais recente', () => {
  const topic = { id: 't1' };
  const state = {
    subjects: [{ id: 's1', topics: [topic] }],
    reviewAgenda: [
      { topicId: 't1', status: 'Concluído', completedAt: '2026-01-05T10:00:00.000Z' },
      { topicRef: 't1', status: 'Concluído', completedAt: '2026-01-10T12:00:00.000Z' },
      { topicId: 't1', status: 'Não iniciado' },
      { topicId: 't2', status: 'Concluído', completedAt: '2026-02-01T00:00:00.000Z' },
    ],
  };
  const s = createStudyMetricsSelectors(
    /** @type {any} */ ({
      getState: () => state,
      todayISO: () => '2026-11-30',
      getTopicById: id => (id === 't1' ? { subject: state.subjects[0], topic } : null),
    })
  );
  s.refreshAllTopicReviewStats();
  assert.equal(topic.reviewCount, 2);
  assert.equal(topic.lastReviewedAt, '2026-01-10T12:00:00.000Z');
});

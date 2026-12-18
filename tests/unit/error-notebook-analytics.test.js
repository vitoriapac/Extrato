import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import { buildErrorNotebookAnalytics } from '../../src/domain/notebook/error-notebook-analytics.js';

const subjects = [
  {
    id: 's1',
    name: 'Direito Administrativo',
    weight: 3,
    topics: [
      { id: 't1', name: 'Licitações' },
      { id: 't2', name: 'Atos' },
    ],
  },
  {
    id: 's2',
    name: 'Português',
    weight: 1,
    topics: [{ id: 't3', name: 'Crase' }],
  },
];

test('buildErrorNotebookAnalytics calcula taxa de cura 14+ dias, reincidência e hotspots ponderados', () => {
  const cCured = createErrorFlashcard({
    id: 'c_cured',
    subjectId: 's1',
    topicId: 't2',
    statementSummary: 'Card antigo curado',
    correctConcept: 'Conceito',
    banca: 'FGV',
    reference: 'Lei 14.133/21',
    errorCategory: 'letraLei',
    createdAt: '2026-11-10T10:00:00.000Z',
    todayDate: '2026-11-10',
  });
  cCured.status = 'mastered';
  cCured.reviewHistory = [{ date: '2026-11-12', rating: 'good', correct: true }];

  const cLeech = createErrorFlashcard({
    id: 'c_leech',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Card maduro ainda gargalo',
    correctConcept: 'Prazo 25%',
    banca: 'FGV',
    reference: 'Lei 14.133/21 art. 125',
    errorCategory: 'pegadinha',
    questionType: 'multiple_choice',
    correctOption: 'D',
    markedOption: 'C',
    createdAt: '2026-11-15T10:00:00.000Z',
    todayDate: '2026-11-15',
  });
  cLeech.status = 'reviewing';
  cLeech.lapseCount = 4;
  cLeech.isLeech = true;
  cLeech.reviewHistory = [
    { date: '2026-11-16', rating: 'again', correct: false, pickedOption: 'C' },
    { date: '2026-11-18', rating: 'again', correct: false, pickedOption: 'A' },
  ];

  const cSuspended = createErrorFlashcard({
    id: 'c_susp',
    subjectId: 's2',
    topicId: 't3',
    statementSummary: 'Card suspenso',
    correctConcept: 'Regra fora do edital',
    createdAt: '2026-11-01T10:00:00.000Z',
    todayDate: '2026-11-01',
  });
  cSuspended.status = 'suspended';

  const report = buildErrorNotebookAnalytics({
    cards: [cCured, cLeech, cSuspended],
    subjects,
    todayDate: '2026-12-17',
    examBanca: 'FGV',
  });

  // 2 ativos maduros (cCured + cLeech; cSuspended ignorado): 1 curado => 50%
  assert.equal(report.cureMetrics.totalCards, 3);
  assert.equal(report.cureMetrics.activeCards, 2);
  assert.equal(report.cureMetrics.suspendedCount, 1);
  assert.equal(report.cureMetrics.activeLeechCount, 1);
  assert.equal(report.cureMetrics.matureCount, 2);
  assert.equal(report.cureMetrics.curedCount, 1);
  assert.equal(report.cureMetrics.cureRatePct, 50);
  // 1 acerto em 3 tentativas totais => 33%
  assert.equal(report.cureMetrics.overallReviewAccuracyPct, 33);

  // Reincidência na mesma alternativa marcada no dia do erro (1 de 2 erros: C vs A)
  assert.equal(report.sameTrapMetrics.evaluatedWrongPicks, 2);
  assert.equal(report.sameTrapMetrics.repeatedOriginalMarkCount, 1);
  assert.equal(report.sameTrapMetrics.sameTrapRatePct, 50);

  // Banca & norma
  assert.equal(report.bancaHotspots[0].banca, 'FGV');
  assert.equal(report.bancaHotspots[0].isExamBanca, true);
  assert.equal(report.bancaHotspots[0].leechCount, 1);

  assert.equal(report.normativeHotspots[0].group, 'Lei 14.133/21');
  assert.equal(report.normativeHotspots[0].cardCount, 2);

  // Hotspot de tópico: (1 pendente + 1*2 leech) * peso 3 = 9
  assert.equal(report.topicHotspots.length, 1);
  assert.equal(report.topicHotspots[0].topicId, 't1');
  assert.equal(report.topicHotspots[0].priorityScore, 9);
});

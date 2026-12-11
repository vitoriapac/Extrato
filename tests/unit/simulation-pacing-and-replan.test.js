import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSimulationTimeCost,
  summarizeSimulationTimePatterns,
} from '../../src/domain/exams/simulation-pacing.js';
import { buildPostSimulationReplan } from '../../src/domain/planning/post-simulation-replan.js';

test('analyzeSimulationTimeCost calcula pontos potenciais perdidos por falta de tempo', () => {
  const cost = analyzeSimulationTimeCost({
    id: 'sim-1',
    date: '2026-11-20',
    total: 80,
    timeShortageId: 's2',
    blankByTimeCount: 8,
    blockOrder: ['P1', 'P2'],
  });
  assert.equal(cost.potentialPointsLostPp, 10);
  assert.equal(cost.timeShortageId, 's2');
  assert.deepEqual(cost.blockOrder, ['P1', 'P2']);
});

test('summarizeSimulationTimePatterns detecta recorrência de falta de tempo', () => {
  const sims = [
    {
      id: 's1',
      nome: 'S1',
      date: '2026-11-10',
      correct: 50,
      total: 80,
      timeShortageId: 'd2',
      blankByTimeCount: 5,
    },
    {
      id: 's2',
      nome: 'S2',
      date: '2026-11-20',
      correct: 52,
      total: 80,
      timeShortageId: 'd2',
      blankByTimeCount: 6,
    },
  ];
  const summary = summarizeSimulationTimePatterns(sims, id =>
    id === 'd2' ? 'Direito Tributário' : id
  );
  assert.equal(summary.recurringShortageId, 'd2');
  assert.equal(summary.recurringCount, 2);
  assert.match(summary.summaryText, /Direito Tributário/);
});

test('buildPostSimulationReplan não infla horas de teoria quando queda decorre de falta de tempo', () => {
  const plan = buildPostSimulationReplan({
    simulation: {
      id: 'sim-time',
      date: '2026-11-25',
      scoring: 'padrao',
      timeShortageId: 's1',
      blankByTimeCount: 6,
      breakdown: [
        { subjectId: 's1', correct: 11, total: 20 }, // 55%, mas 11/14 (~79%) nas respondidas -> falta de tempo
        { subjectId: 's2', correct: 8, total: 20 }, // 40% -> lacuna real de conteúdo
      ],
    },
    subjects: [
      { id: 's1', name: 'Contabilidade' },
      { id: 's2', name: 'Direito Constitucional' },
    ],
    availableMinutes: 120,
  });

  assert.equal(plan.adjustments.length, 1);
  assert.equal(plan.adjustments[0].subjectId, 's2');
  assert.equal(plan.pacingNotices.length, 1);
  assert.match(plan.pacingNotices[0], /Contabilidade/);
});

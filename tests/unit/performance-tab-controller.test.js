import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { ShiftEnergyCard } from '../../src/ui/tabs/performance/ShiftEnergyCard.js';
import { buildShiftEnergyViewModel } from '../../src/application/analytics/build-shift-energy-view-model.js';
import { createPerformanceTabController } from '../../src/ui/tabs/performance/performance-tab-controller.js';

function createMockDeps() {
  const elements = {};
  function makeEl(id) {
    elements[id] = {
      innerHTML: '',
      textContent: '',
      append: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    return elements[id];
  }

  const mockDoc = {
    getElementById: id => elements[id] || makeEl(id),
  };

  const state = {
    progressHistory: [],
    examBlueprint: { activeExamTags: [] },
    subjects: [{ id: 's1', name: 'Português' }],
    studySessions: [],
    questoes: [],
    simulados: [],
    dailyPlans: [],
  };

  const deps = {
    document: mockDoc,
    getState: () => state,
    todayISO: () => '2026-10-28',
    formatDatePt: d => d,
    escapeHtml: s => String(s ?? ''),
    escapeAttr: s => String(s ?? ''),
    examEvidenceContext: () => ({
      content: { eligibleTopics: [] },
      sessions: { included: [] },
      questions: { included: [] },
    }),
    examScopedSubjects: () => [{ id: 's1', name: 'Português' }],
    examScopedSimulations: () => [],
    activeSubjects: () => [{ id: 's1', name: 'Português' }],
    subjectRadarModel: () => ({
      labels: ['Teoria', 'Questões', 'Revisão'],
      datasets: [{ data: [80, 70, 90] }],
    }),
  };

  return { deps, elements, getState: () => state };
}

test('PerformanceTabController — recordProgressSnapshot e renderProgressChart', () => {
  const { deps, elements, getState } = createMockDeps();
  const controller = createPerformanceTabController(deps);

  controller.recordProgressSnapshot(75);
  const history = getState().progressHistory;
  assert.equal(history.length, 1);
  assert.equal(history[0].pct, 75);
  assert.equal(history[0].date, '2026-10-28');

  // Atualiza mesmo dia sem duplicar
  controller.recordProgressSnapshot(80);
  assert.equal(history.length, 1);
  assert.equal(history[0].pct, 80);

  controller.renderProgressChart();
  assert.ok(elements['progressChart'].innerHTML.length > 0);
});

test('PerformanceTabController — renderRadarDisciplinas e setRadarSubject', () => {
  const { deps, elements } = createMockDeps();
  const controller = createPerformanceTabController(deps);

  controller.renderRadarDisciplinas();
  assert.ok(elements['radarChart'].innerHTML.length > 0);

  controller.setRadarSubject('slot1', 's1');
  assert.ok(elements['radarChart'].innerHTML.length > 0);
});

test('PerformanceTabController — renderPerformance renderiza container principal', () => {
  const { deps, elements } = createMockDeps();
  const controller = createPerformanceTabController(deps);

  controller.renderPerformance();
  assert.ok(elements['performancePage'].innerHTML.length > 0);
  assert.match(elements['performancePage'].innerHTML, /Resumo|Por disciplina/);
  // A referência de ritmo por carreira mora em Planejamento (Prova e metas); Desempenho não a carrega.
  assert.doesNotMatch(elements['performancePage'].innerHTML, /performanceCareerBenchmarkMount/);
});

test('ShiftEnergyCard Preact Component — renderiza turnos e pico cognitivo', () => {
  const model = buildShiftEnergyViewModel({
    sessions: [
      {
        startedAt: '2026-10-15T08:00:00Z',
        durationSeconds: 3600,
        focusLevel: 'deep',
        energyLevel: 'high',
        questionsResolved: 10,
        questionsCorrect: 9,
      },
      {
        startedAt: '2026-10-15T14:00:00Z',
        durationSeconds: 3600,
        focusLevel: 'normal',
        energyLevel: 'normal',
      },
      {
        startedAt: '2026-10-15T20:00:00Z',
        durationSeconds: 3600,
        focusLevel: 'distracted',
        energyLevel: 'low',
      },
    ],
  });

  const html = render(h(ShiftEnergyCard, { model }));
  assert.match(html, /Turno de estudo/);
  assert.match(html, /Manhã/);
  assert.match(html, /Tarde/);
  assert.match(html, /Noite/);
  assert.match(html, /3 h/);

  const uneven = buildShiftEnergyViewModel({
    sessions: [
      { startedAt: '2026-10-15T08:00:00Z', durationSeconds: 2100, focusLevel: 'normal' }, // 35m
      { startedAt: '2026-10-15T14:00:00Z', durationSeconds: 1500, focusLevel: 'normal' }, // 25m
      { startedAt: '2026-10-15T20:00:00Z', durationSeconds: 1800, focusLevel: 'normal' }, // 30m
    ],
  });
  assert.equal(
    uneven.shifts.reduce((sum, s) => sum + s.studyMinutes, 0),
    uneven.totalStudyMinutes
  );
  assert.equal(uneven.totalStudyMinutes, 90);
});

test('Melhorias analíticas de Desempenho (P0-P3): paginação, formatação PT-BR, banda de simulados e corte adaptativo', async () => {
  const { renderExamClassificationReview } =
    await import('../../src/ui/renderers/exam-classification-review-renderer.js');
  const { renderPerformanceTopicDialog } =
    await import('../../src/ui/performance/performance-topic-renderer.js');
  const { simulateWhatIfScenario } =
    await import('../../src/domain/forecasts/what-if-simulator.js');
  const { buildPerformanceAnalysis } =
    await import('../../src/application/questions/build-performance-analysis.js');
  const { renderSimulationTrendChart } =
    await import('../../src/ui/renderers/simulations-renderer.js');

  // P1-3: paginação em 20 itens sem duplicar centenas de <option> no render inicial
  const manyQuestions = Array.from({ length: 25 }, (_, i) => ({
    examId: 'ex1',
    questionNumber: i + 1,
    topicId: 't1',
    classification: { confidence: 0.8, method: 'catalog' },
  }));
  const reviewHtml = renderExamClassificationReview({
    exams: [
      {
        id: 'ex1',
        institution: 'BB',
        year: 2023,
        examName: 'Escriturário',
        board: 'Cesgranrio',
        examTags: ['bb'],
      },
    ],
    examQuestions: manyQuestions,
    subjects: [
      {
        id: 's1',
        name: 'Português',
        topics: Array.from({ length: 50 }, (_, idx) => ({
          id: `t${idx + 1}`,
          name: `Tópico ${idx + 1}`,
          examTags: ['bb'],
        })),
      },
    ],
    activeExamTags: ['bb'],
  });
  assert.match(reviewHtml, /25 questões · página 1 de 2/);
  assert.equal((reviewHtml.match(/class="exam-classification-row"/g) || []).length, 20);
  assert.ok((reviewHtml.match(/<option /g) || []).length <= 120);

  // P2-1: vírgula decimal PT-BR no modal de tópico e no simulador
  const topicHtml = renderPerformanceTopicDialog(
    {
      subjectId: 's1',
      topic: { id: 't1', name: 'Crase', accuracy: 68.6, questions: 35, mastery: 72, retention: 64 },
      evolution: { state: 'empty', buckets: [] },
      events: [],
    },
    { formatDate: d => d, escapeHtml: s => String(s) }
  );
  assert.match(topicHtml, /68,6%/);
  assert.doesNotMatch(topicHtml, /68\.6%/);

  const simResult = simulateWhatIfScenario(
    {
      dailyMinutesDelta: 30,
      currentMetrics: {
        readinessScore: 60,
        coverageScore: 40,
        masteryScore: 55,
        weeklyStudyMinutes: 720,
      },
    },
    { subjects: [], studySessions: [], metas: { metaAprovacao: 80, horasPorDia: { 1: 2 } } }
  );
  assert.ok(simResult.insights.some(line => line.includes('3,5 horas extras')));

  // P2-3 e P2-4: singular "Último simulado" e margem direita da faixa projetada
  const simChartHtml = renderSimulationTrendChart({
    items: [{ id: 'sim1', date: '2026-10-10', nome: 'Prova 1', correct: 80, total: 100 }],
    scoreFor: () => 80,
    formatDate: d => d,
    escapeHtml: s => String(s),
    band: { low: 70, high: 85 },
  });
  assert.match(simChartHtml, /Último simulado/);
  assert.doesNotMatch(simChartHtml, /Últimos 1 simulados/);

  // P3-3: limiar adaptativo por janela (10 para 30d, 15 para 90d, 30 para all)
  assert.equal(
    buildPerformanceAnalysis({ today: '2026-12-09', period: '30' }).minTopicHalfSample,
    10
  );
  assert.equal(
    buildPerformanceAnalysis({ today: '2026-12-09', period: '90' }).minTopicHalfSample,
    15
  );
  assert.equal(
    buildPerformanceAnalysis({ today: '2026-12-09', period: 'all' }).minTopicHalfSample,
    30
  );
});

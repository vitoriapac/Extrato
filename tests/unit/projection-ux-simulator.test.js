import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAchievementProjection } from '../../src/application/projection/build-achievement-projection.js';
import { buildProjectionRequirements } from '../../src/application/projection/build-projection-requirements.js';
import { simulateProjectionScenario } from '../../src/application/projection/simulate-projection-scenario.js';
import {
  renderAchievementProjection,
  renderProjectionScenarioResult,
} from '../../src/ui/performance/achievement-projection-renderer.js';
import { projectionScenarios } from '../fixtures/projection-scenarios/scenarios.js';

const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const { expected, studySessions, ...input } = projectionScenarios.longDeadline;
const baseline = {
  today: input.today,
  inputs: input,
  weeklyCapacityMinutes: 600,
  plannedMinutes: 660,
};

test('estado insuficiente deriva faltas dos limiares reais e orienta próximo passo', () => {
  const model = buildAchievementProjection(projectionScenarios.insufficient);
  const result = buildProjectionRequirements(model);
  assert.equal(
    result.pending.find(item => item.label.includes('Simulados')).guidance.includes('mais 2'),
    true
  );
  const html = renderAchievementProjection(model, { escapeHtml });
  assert.match(html, /Projeção ainda indisponível/);
  assert.match(html, /mais 2 simulado/);
  assert.match(html, /Registrar simulado/);
  assert.match(html, /data-evidence-state="insufficient"/);
  const absent = structuredClone(model);
  absent.evidence.observationCount = 0;
  assert.match(
    renderAchievementProjection(absent, { escapeHtml }),
    /data-evidence-state="no_data"/
  );
  const configured = structuredClone(model);
  configured.evidence = {
    ...configured.evidence,
    observationCount: 100,
    sampleSize: 10000,
    spanDays: 365,
  };
  configured.exam.daysRemaining = null;
  assert.match(
    renderAchievementProjection(configured, { escapeHtml }),
    /data-evidence-state="not_applicable"/
  );
});

test('histórico mostra cinco registros e expande os restantes sem recalcular passado', () => {
  const model = buildAchievementProjection(input);
  const history = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-09-${String(index + 1).padStart(2, '0')}`,
    status: index < 3 ? 'at_risk' : 'attention',
    confidence: { level: 'low' },
  }));
  const saved = structuredClone(history);
  const html = renderAchievementProjection(model, { history, escapeHtml });
  assert.match(html, /Histórico da trajetória/);
  assert.match(html, /2026-09-07/);
  assert.match(html, /Em risco → Atenção/);
  assert.deepEqual(history, saved);
  assert.match(html, /Ver valores do gráfico/);
  assert.match(html, /meta 80%/);
});

test('trajetória em atenção mostra prévia somente leitura e explica a origem do tempo', () => {
  const model = buildAchievementProjection(input),
    recoveryPlan = {
      status: 'recoverable',
      basis: { trajectoryStatus: 'attention' },
      capacity: { current: 600, proposed: 600 },
      totalMinutes: { current: 540, proposed: 540 },
      transferMinutes: 60,
      from: { name: 'Português' },
      to: { name: 'Matemática Financeira' },
      changes: [
        { subjectName: 'Português', beforeMinutes: 180, afterMinutes: 120, deltaMinutes: -60 },
        {
          subjectName: 'Matemática Financeira',
          beforeMinutes: 180,
          afterMinutes: 240,
          deltaMinutes: 60,
        },
      ],
      explanation: ['Português está consolidado.', 'A lacuna em Matemática tem alto impacto.'],
    };
  const html = renderAchievementProjection(model, { escapeHtml, recoveryPlan });
  assert.match(html, /Ver plano de recuperação/);
  assert.match(html, /recoveryPreviewDialog/);
  assert.match(html, /capacidade semanal será preservada em 10 h/i);
  assert.match(html, /A origem é Português/);
  assert.match(html, /A prévia não alterou o plano nem o histórico/);
  assert.doesNotMatch(
    renderAchievementProjection({ ...model, status: 'on_track' }, { escapeHtml, recoveryPlan }),
    /data-recovery-preview-open/
  );
});

test('simulação altera interpretação e encaixe sem mutar base, persistir ou prever nota', () => {
  const source = structuredClone(baseline);
  const result = simulateProjectionScenario({
    baseline,
    scenario: { targetScore: 85, examDate: '2026-10-11', weeklyCapacityMinutes: 720 },
  });
  assert.equal(result.state, 'ready');
  assert.equal(result.current.status, 'attention');
  assert.equal(result.simulated.status, 'at_risk');
  assert.equal(result.current.planFit.shortfallMinutes, 60);
  assert.equal(result.simulated.planFit.remainingMinutes, 60);
  assert.equal(result.projection.projection.examDayScore, null);
  assert.equal(result.projection.projection.approvalProbability, null);
  assert.deepEqual(baseline, source);
  const html = renderProjectionScenarioResult(result, { escapeHtml });
  assert.match(html, /Resultado simulado/);
  assert.match(html, /Nenhum dado real foi alterado/);
});

test('comparação do simulador descreve redistribuição sem projetar melhora de nota', () => {
  const result = {
    state: 'ready',
    current: {
      status: 'at_risk',
      targetScore: 80,
      daysRemaining: 50,
      weeklyCapacityMinutes: 600,
      planFit: { remainingMinutes: 60, shortfallMinutes: 0 },
    },
    simulated: {
      status: 'attention',
      targetScore: 80,
      daysRemaining: 35,
      weeklyCapacityMinutes: 600,
      planFit: { remainingMinutes: 60, shortfallMinutes: 0 },
    },
    note: 'Capacidade compara a carga atual.',
    recovery: {
      current: {
        status: 'recoverable',
        capacity: { current: 600, proposed: 600 },
        totalMinutes: { current: 540, proposed: 540 },
        transferMinutes: 60,
        from: { name: 'Português' },
        to: { name: 'Matemática' },
      },
      simulated: {
        status: 'limited',
        reason: 'A capacidade não permite outra transferência.',
        capacity: { current: 600, proposed: 600 },
        totalMinutes: { current: 540, proposed: 540 },
      },
    },
  };
  const html = renderProjectionScenarioResult(result, { escapeHtml });
  assert.match(html, /Plano atual vs\. plano de recuperação/);
  assert.match(html, /Português → Matemática/);
  assert.match(html, /A simulação não prevê melhora de nota/);
  assert.match(html, /A capacidade não permite outra transferência/);
});

test('cenários inválidos são bloqueados', () => {
  for (const scenario of [
    { targetScore: 101, examDate: '2026-10-11', weeklyCapacityMinutes: 600 },
    { targetScore: 80, examDate: '2026-02-30', weeklyCapacityMinutes: 600 },
    { targetScore: 80, examDate: '2026-09-01', weeklyCapacityMinutes: 600 },
    { targetScore: 80, examDate: '2026-10-11', weeklyCapacityMinutes: -1 },
  ])
    assert.equal(simulateProjectionScenario({ baseline, scenario }).state, 'invalid');
});

test('aumentar somente a capacidade não altera trajetória nem histórico', () => {
  const source = structuredClone(baseline);
  const result = simulateProjectionScenario({
    baseline,
    scenario: { targetScore: 80, examDate: '2026-12-30', weeklyCapacityMinutes: 900 },
  });
  assert.equal(result.state, 'ready');
  assert.equal(result.simulated.status, result.current.status);
  assert.equal(result.simulated.daysRemaining, result.current.daysRemaining);
  assert.equal(result.simulated.planFit.remainingMinutes, 240);
  assert.equal(result.current.planFit.shortfallMinutes, 60);
  assert.deepEqual(baseline, source);
});

import { buildProjectionEvidenceExplanation } from '../../src/application/projection/build-projection-evidence-explanation.js';
import { buildProjectionConfidence } from '../../src/application/projection/build-projection-confidence.js';
test('explicação separa amostra, faixa atual, tendência e nota futura sem mutação', () => {
  const model = buildAchievementProjection(input),
    before = structuredClone(model),
    explanation = buildProjectionEvidenceExplanation(model);
  assert.deepEqual(model, before);
  assert.equal(explanation.facts[0].value, model.evidence.observationCount);
  assert.equal(explanation.facts[1].value, model.evidence.sampleSize);
  assert.match(explanation.bandMeaning, /não é uma nota prevista/);
  assert.match(explanation.trendMeaning, /não é extrapolada/);
  const html = renderAchievementProjection(model, { escapeHtml });
  assert.match(html, /Faixa, confiança e limites/);
  assert.match(html, /no máximo confiança moderada/);
});
test('confiança explica composição desconhecida e calibração sem promover o nível', () => {
  const confidence = buildProjectionConfidence(
    {
      available: true,
      confidence: 'low',
      evidence: { compositionKnown: false },
      calibration: { state: 'insufficient' },
    },
    { forecast30: { available: true } }
  );
  assert.equal(confidence.level, 'low');
  assert.ok(confidence.reasons.some(reason => reason.includes('disciplina')));
  assert.ok(confidence.reasons.some(reason => reason.includes('retrospectivos')));
  assert.equal(buildProjectionConfidence(null, null).level, 'insufficient');
});

test('hierarquia da projeção preserva resultado, meta e confiança contextual sem repetir resumo', () => {
  const model = buildAchievementProjection(input),
    before = JSON.stringify(model),
    html = renderAchievementProjection(model, { escapeHtml });
  assert.ok(
    html.indexOf('<span>Acerto em simulados comparáveis') < html.indexOf('<span>Meta de nota')
  );
  assert.ok(
    html.indexOf('achievement-projection__metrics') < html.indexOf('Como a faixa foi calculada')
  );
  assert.match(html, /decision-explanation/);
  assert.doesNotMatch(html, /<details[^>]*decision-explanation[^>]* open/);
  assert.equal(html.split(escapeHtml(model.summary)).length - 1, 1);
  assert.equal(JSON.stringify(model), before);
});

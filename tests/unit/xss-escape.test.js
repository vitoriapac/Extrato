import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, escapeAttr } from '../../src/core/utils.js';
import { renderErrorProfileChart } from '../../src/ui/performance/error-profile-chart.js';
import { renderSelectionStep } from '../../src/features/exam-import/exam-import-renderer.js';

const payload = '"><img src=x onerror=alert(1)>';
// Nenhum elemento/atributo novo pode surgir: o texto hostil deve aparecer apenas escapado.
const assertEscaped = html => {
  assert.doesNotMatch(html, /<img\b/i);
  assert.doesNotMatch(html, /"><img/i);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
};

test('gráfico de perfil de erros escapa rótulo de categoria (inclui aria-label)', () => {
  const html = renderErrorProfileChart({
    categories: [{ label: payload, count: 3 }],
    totalErrors: 3,
    escapeHtml,
  });
  assertEscaped(html);
});

test('etapa de seleção do importador escapa nome e id de disciplina', () => {
  const html = renderSelectionStep(
    {
      visibleSubjects: [
        { id: payload, name: payload, selectedCount: 0, totalCount: 1, checked: false },
      ],
      selectedTopics: 0,
      totalTopics: 1,
    },
    { escapeHtml, escapeAttr }
  );
  assertEscaped(html);
});

// Modais que ainda montam HTML como texto (fechamento semanal e assistente inicial).
test('mapa de lacunas e histórico de decisões escapam nomes do usuário', async () => {
  const { renderGapMap, renderDecisionHistory } =
    await import('../../src/ui/renderers/studytrack32-renderer.js');
  assertEscaped(
    renderGapMap({ items: [{ name: payload, priority: 50, gap: 10, factors: {} }] }, { escapeHtml })
  );
  const decision = {
    subjectName: payload,
    topicName: payload,
    strategyLabel: payload,
    reasons: [payload],
  };
  assertEscaped(renderDecisionHistory({ items: [decision], current: [decision] }, { escapeHtml }));
});

test('histórico de prioridades escapa disciplina e tópico', async () => {
  const { renderPriorityHistory } =
    await import('../../src/ui/renderers/strategic-history-renderer.js');
  assertEscaped(
    renderPriorityHistory({
      subjects: [{ id: payload, name: payload }],
      subjectId: '',
      rows: [{ subjectName: payload, topicName: payload, state: payload, history: [] }],
    })
  );
});

test('prévia do assistente inicial escapa matérias e atividades', async () => {
  const { renderOnboardingContent } =
    await import('../../src/features/onboarding/onboarding-renderer.js');
  const html = renderOnboardingContent(
    {
      current: { id: 'plan' },
      steps: [{ id: 'plan' }],
      hasGoal: true,
      examDate: '2027-03-14',
      subjects: [{ id: 's1', name: payload }],
      firstActivities: [{ subject: payload, topic: payload, minutes: 30 }],
      availableMinutes: 600,
      estimatedNeedMinutes: 600,
      topicCount: 1,
    },
    { escapeHtml, escapeAttr }
  );
  assertEscaped(html);
});

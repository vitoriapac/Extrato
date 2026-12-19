import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOnboardingViewModel } from '../../src/application/onboarding/build-onboarding-view-model.js';

test('onboarding aponta a próxima etapa sem substituir histórico real', () => {
  const empty = buildOnboardingViewModel({ subjects: [], hoursByDay: { 0: 0 } });
  assert.equal(empty.next.id, 'goal');
  assert.equal(empty.visible, true);
  const configured = buildOnboardingViewModel({
    examDate: '2026-12-01',
    hoursByDay: { 1: 2 },
    subjects: [{ topics: [{ name: 'Princípios', archived: false }] }],
  });
  assert.equal(configured.completed, 3);
  assert.equal(configured.next.id, 'plan');
  const legacy = buildOnboardingViewModel({ sessions: [{ id: 'session' }] });
  assert.equal(legacy.visible, false);
});

test('onboarding não marca etapas preenchidas por padrão antes da etapa anterior', () => {
  const prefilled = buildOnboardingViewModel({
    hoursByDay: { 1: 2.5 },
    subjects: [{ topics: [{ name: 'Princípios', archived: false }] }],
  });
  assert.equal(prefilled.completed, 0);
  assert.equal(prefilled.next.id, 'goal');
  assert.deepEqual(
    prefilled.steps.map(step => step.status),
    ['current', 'pending', 'pending', 'pending']
  );
});
test('onboarding calcula capacidade e bloqueia proposta sem atividades elegíveis', () => {
  const model = buildOnboardingViewModel({
    examDate: '2026-12-01',
    today: '2026-09-14',
    hoursByDay: { 1: 2, 3: 1 },
    subjects: [
      {
        id: 's1',
        name: 'Direito',
        topics: [
          {
            name: 'Princípios',
            difficulty: 'Difícil',
            estimatedStudyMinutes: 120,
            archived: false,
          },
        ],
      },
    ],
    currentStep: 'availability',
    presets: [{ id: 'bb' }],
    presetId: 'bb',
  });
  assert.equal(model.current.id, 'availability');
  assert.equal(model.availableMinutes, 180);
  assert.equal(model.estimatedNeedMinutes, 120);
  assert.equal(model.topicCount, 1);
  assert.equal(model.canConfigurePlan, true);
  assert.equal(model.canCreatePlan, false);
});
test('onboarding habilita confirmação somente com atividade do planejamento real', () => {
  const model = buildOnboardingViewModel({
    examDate: '2026-12-01',
    hoursByDay: { 1: 2 },
    subjects: [{ topics: [{ name: 'Princípios', archived: false }] }],
    planPreview: {
      state: 'proposal',
      items: [{ subjectName: 'Direito', topicName: 'Princípios', minutes: 40 }],
    },
  });
  assert.equal(model.hasEligibleActivities, true);
  assert.equal(model.canCreatePlan, true);
});
test('onboarding usa a ordem e as alocações do plano real na prévia', () => {
  const model = buildOnboardingViewModel({
    subjects: [{ name: 'Matemática', topics: [{ name: 'Porcentagem' }] }],
    planPreview: {
      state: 'ready',
      items: [
        { subjectName: 'Português', topicName: 'Interpretação', minutes: 35 },
        { subjectName: 'Matemática', topicName: 'Porcentagem', minutes: 50 },
      ],
    },
  });
  assert.deepEqual(model.firstActivities, [
    { subject: 'Português', topic: 'Interpretação', minutes: 35 },
    { subject: 'Matemática', topic: 'Porcentagem', minutes: 50 },
  ]);
  assert.equal(model.planPreviewState, 'ready');
});

test('onboarding expõe caminhos de conteúdo incluindo colar edital PDF', () => {
  const model = buildOnboardingViewModel({ subjects: [] });
  assert.ok(Array.isArray(model.contentPaths));
  const pasteAction = model.contentPaths.find(p => p.action === 'paste-syllabus');
  assert.ok(pasteAction);
  assert.equal(pasteAction.label, 'Colar texto do edital (PDF)');
  const sixMonths = model.dateShortcuts.find(item => item.offsetDays === 180);
  assert.equal(sixMonths?.sublabel, 'Prazo longo');
});

test('prévia lista as matérias do edital escolhido que ficaram fora do plano', () => {
  const model = buildOnboardingViewModel({
    examDate: '2027-08-15',
    hoursByDay: { 1: 2 },
    presetId: 'tj',
    presets: [
      {
        id: 'tj',
        name: 'TJ',
        subjects: [
          { catalogId: 'pt', name: 'Português' },
          { catalogId: 'red', name: 'Redação' },
        ],
      },
    ],
    subjects: [{ catalogId: 'pt', name: 'Língua Portuguesa', topics: [{ name: 'Crase' }] }],
  });
  assert.deepEqual(model.leftOutSubjects, ['Redação']);
});

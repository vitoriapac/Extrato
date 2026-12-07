import test from 'node:test';
import assert from 'node:assert/strict';
import { createExamImportModalController } from '../../src/features/exam-import/exam-import-modal-controller.js';

function createMockDom() {
  const elements = new Map();

  function getElement(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        innerHTML: '',
        textContent: '',
        hidden: false,
        disabled: false,
        value: '',
        dataset: {},
        classList: {
          classes: new Set(),
          add: c => elements.get(id).classList.classes.add(c),
          remove: c => elements.get(id).classList.classes.delete(c),
          contains: c => elements.get(id).classList.classes.has(c),
        },
        querySelectorAll: () => [],
        querySelector: () => null,
        addEventListener: () => {},
        focus: () => {},
      });
    }
    return elements.get(id);
  }

  const doc = {
    getElementById: id => getElement(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    activeElement: null,
  };

  return { doc, elements };
}

function createBaseContext(doc) {
  let toasts = [];
  let persists = 0;
  let activeTagsRecorded = null;

  const state = {
    subjects: [
      {
        id: 'sub-1',
        name: 'Português',
        examMetrics: {
          bb: { mappingType: 'direct', expectedQuestions: 10, questionWeight: 1.5, official: true },
        },
      },
    ],
    examBlueprint: {
      subjects: [],
      activeExamTags: [],
    },
  };

  const EXAM_PRESETS = [
    {
      id: 'bb-preset',
      name: 'Banco do Brasil',
      sources: ['bb'],
      examTags: ['bb'],
      subjects: [
        {
          id: 'sub-1',
          name: 'Português',
          topics: [{ id: 'top-1', name: 'Ortografia', examTags: ['bb'] }],
        },
      ],
    },
  ];

  const EXAM_SOURCES = {
    bb: { label: 'Banco do Brasil', official: true },
  };

  const examImportService = {
    preview: (subjectIds, topicIds) => ({
      addedSubjects: 0,
      addedTopics: 0,
      metadataUpdates: 1,
    }),
    importBlueprint: () => ({
      addedSubjects: 0,
      addedTopics: 0,
      metadataUpdates: 1,
    }),
  };

  const context = {
    document: doc,
    state,
    examImportService,
    EXAM_PRESETS,
    EXAM_SOURCES,
    EXAM_TAGS: { BB: 'bb', CAIXA: 'caixa', CAIXA_TI: 'caixa-ti' },
    ensureExamCatalog: async () => {},
    isCommonTopic: () => false,
    normalizeExamTags: tags => tags,
    setActiveExamTags: (st, tags) => {
      activeTagsRecorded = tags;
      st.examBlueprint.activeExamTags = tags;
    },
    persistAndRender: () => {
      persists++;
    },
    showToast: msg => {
      toasts.push(msg);
    },
    pluralize: (c, s, p) => `${c} ${c === 1 ? s : p || s + 's'}`,
  };

  return {
    context,
    state,
    toasts,
    getPersists: () => persists,
    getActiveTags: () => activeTagsRecorded,
  };
}

test('ExamImportModalController - open, render and close modal', async () => {
  const { doc, elements } = createMockDom();
  const { context } = createBaseContext(doc);
  const controller = createExamImportModalController(/** @type {any} */ (context));

  await controller.openExamImport('bb-preset');
  const overlay = elements.get('examImportOverlay');
  assert.ok(overlay.classList.contains('show'));
  assert.equal(controller.state.presetId, 'bb-preset');

  controller.closeExamImport();
  assert.equal(overlay.classList.contains('show'), false);
});

test('ExamImportModalController - applyPresetBlueprintDefaults', () => {
  const { doc } = createMockDom();
  const { context, state, getActiveTags } = createBaseContext(doc);
  const controller = createExamImportModalController(/** @type {any} */ (context));

  controller.applyPresetBlueprintDefaults(context.EXAM_PRESETS[0]);
  assert.equal(state.examBlueprint.subjects.length, 1);
  assert.equal(state.examBlueprint.subjects[0].subjectId, 'sub-1');
  assert.equal(state.examBlueprint.subjects[0].expectedQuestions, 10);
  assert.deepEqual(getActiveTags(), ['bb']);
});

const focusProfile = () => ({
  id: 'a',
  name: 'Prova A',
  examDate: '2027-03-01',
  targetScore: 80,
  masteryTarget: 80,
  configuredAt: null,
  subjects: [{ subjectId: 'sub-x', expectedQuestions: 5, questionWeight: 2, priority: 'alta' }],
  interest: 'principal',
  status: 'ativa',
});

test('ExamImportModalController - edital de outra prova vai para o perfil dela, sem tocar o foco', () => {
  const { doc } = createMockDom();
  const { context, state, getActiveTags } = createBaseContext(doc);
  /** @type {any} */ (state).examProfiles = [focusProfile()];
  /** @type {any} */ (state).examFocusId = 'a';
  /** @type {any} */ (state).examDate = '2027-03-01';
  Object.assign(state.examBlueprint, {
    examDate: '2027-03-01',
    targetScore: 80,
    masteryTarget: 80,
    configuredAt: null,
    subjects: structuredClone(focusProfile().subjects),
  });
  const before = structuredClone(state.examBlueprint);
  const controller = createExamImportModalController(
    /** @type {any} */ ({ ...context, todayISO: () => '2026-11-30' })
  );

  controller.applyPresetBlueprintDefaults(context.EXAM_PRESETS[0]);

  assert.deepEqual(state.examBlueprint, before);
  assert.equal(getActiveTags(), null);
  const profiles = /** @type {any} */ (state).examProfiles;
  const bb = profiles.find(p => p.id === 'bb');
  assert.deepEqual(
    bb.subjects.map(s => [s.subjectId, s.expectedQuestions, s.questionWeight]),
    [['sub-1', 10, 1.5]]
  );
  assert.deepEqual(profiles.find(p => p.id === 'a').subjects, focusProfile().subjects);
});

test('ExamImportModalController - sem perfis, o edital vai para o blueprint e vira a primeira prova', () => {
  const { doc } = createMockDom();
  const { context, state } = createBaseContext(doc);
  const controller = createExamImportModalController(
    /** @type {any} */ ({ ...context, todayISO: () => '2026-11-30' })
  );

  controller.applyPresetBlueprintDefaults(context.EXAM_PRESETS[0]);

  assert.equal(state.examBlueprint.subjects.length, 1);
  const [first] = /** @type {any} */ (state).examProfiles;
  assert.equal(first.id, 'bb');
  assert.equal(first.subjects[0].subjectId, 'sub-1');
});

test('ExamImportModalController - entrada via página pública (?edital=) hidrata preset e abre no passo 2 já selecionado', async () => {
  const { doc } = createMockDom();
  const { context } = createBaseContext(doc);
  let hydratedId = null;
  /** @type {any} */ (context).ensureExamPreset = async presetId => {
    hydratedId = presetId;
    return context.EXAM_PRESETS[0];
  };
  const controller = createExamImportModalController(/** @type {any} */ (context));

  await controller.openExamImport('bb-preset', 'public_page');
  assert.equal(hydratedId, 'bb-preset');
  assert.equal(controller.state.step, 2);
  assert.equal(controller.state.topicIds.has('sub-1:top-1'), true);

  // Assistente com concurso escolhido no passo 1 também pula a escolha.
  await controller.openExamImport('bb-preset', 'onboarding');
  assert.equal(controller.state.step, 2);
  assert.equal(controller.state.topicIds.has('sub-1:top-1'), true);

  // Sem concurso escolhido, o assistente abre na lista.
  await controller.openExamImport('undecided', 'onboarding');
  assert.equal(controller.state.step, 1);

  // Abertura padrão sem origin public_page mantém passo 1 e 0 tópicos marcados.
  await controller.openExamImport('bb-preset');
  assert.equal(controller.state.step, 1);
  assert.equal(controller.state.topicIds.size, 0);
});

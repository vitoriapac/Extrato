import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorNotebookController } from '../../src/ui/controllers/error-notebook-controller.js';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import { configureUndo } from '../../src/ui/undoable.js';

test('error-notebook-controller — inicializa inativo e alterna com toggle() e open()', () => {
  let activatedTab = '';
  const controller = createErrorNotebookController({
    getState: () => /** @type {any} */ ({ errorFlashcards: [], subjects: [], questoes: [] }),
    getMount: () => null,
    getMainContainer: () => null,
    getToggleBtn: () => null,
    getDueAgendaMount: () => null,
    getDueTodayMount: () => null,
    todayISO: () => '2026-10-27',
    nowISO: () => '2026-10-27T12:00:00.000Z',
    persistAndRender: () => {},
    showToast: () => {},
    activateTab: tab => {
      activatedTab = tab;
    },
  });

  assert.equal(controller.isActive(), false);
  controller.toggle();
  assert.equal(controller.isActive(), true);
  controller.setActive(false);
  assert.equal(controller.isActive(), false);

  controller.open();
  assert.equal(controller.isActive(), true);
  assert.equal(activatedTab, 'questoes');
});

test('error-notebook-controller — syncView atualiza visibilidade dos elementos DOM e labels', () => {
  const heading = { textContent: 'Questões resolvidas' };
  const ownerDocument = {
    querySelector: () => null,
    getElementById: id => (id === 'questoesSectionHeading' ? heading : null),
  };
  const mount = { hidden: true, ownerDocument };
  const mainContainer = { hidden: false };
  const toggleBtn = {
    textContent: '',
    classList: {
      added: '',
      removed: '',
      add(cls) {
        this.added = cls;
      },
      remove(cls) {
        this.removed = cls;
      },
    },
  };

  let mounted = false;
  let unmounted = false;

  const controller = createErrorNotebookController({
    getState: () => /** @type {any} */ ({ errorFlashcards: [], subjects: [], questoes: [] }),
    getMount: () => /** @type {any} */ (mount),
    getMainContainer: () => /** @type {any} */ (mainContainer),
    getToggleBtn: () => /** @type {any} */ (toggleBtn),
    getDueAgendaMount: () => null,
    getDueTodayMount: () => null,
    todayISO: () => '2026-10-27',
    nowISO: () => '2026-10-27T12:00:00.000Z',
    persistAndRender: () => {},
    showToast: () => {},
    activateTab: () => {},
    mount: () => {
      mounted = true;
    },
    unmount: () => {
      unmounted = true;
    },
  });

  // Inicialmente inativo: mainContainer visível, mount escondido
  assert.equal(controller.syncView(), false);
  assert.equal(mount.hidden, true);
  assert.equal(mainContainer.hidden, false);
  assert.equal(heading.textContent, 'Questões resolvidas');
  assert.equal(toggleBtn.textContent, 'Caderno de Erros (Flashcards)');

  // Ativa: mainContainer escondido, mount visível
  controller.setActive(true);
  assert.equal(controller.syncView(), true);
  assert.equal(mount.hidden, false);
  assert.equal(mainContainer.hidden, true);
  assert.equal(heading.textContent, 'Caderno de Erros');
  assert.equal(toggleBtn.textContent, 'Visão de questões');
  assert.equal(toggleBtn.classList.added, 'btn-primary');
});

test('error-notebook-controller — edita card e exclui com suporte a Desfazer', () => {
  const card = createErrorFlashcard({
    id: 'efc_u1',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Enunciado inicial',
    correctConcept: 'Regra inicial',
    todayDate: '2026-12-08',
  });
  const state = /** @type {any} */ ({
    subjects: [{ id: 's1', name: 'Português', topics: [{ id: 't1', name: 'Crase' }] }],
    questoes: [],
    errorFlashcards: [card],
  });
  let capturedProps = /** @type {any} */ (null);
  let lastUndo = /** @type {(() => void) | null} */ (null);
  const toasts = /** @type {string[]} */ ([]);
  const mount = { hidden: true };

  configureUndo({
    getState: () => state,
    persistAndRender: () => {},
    showToast: msg => toasts.push(msg),
    showUndoToast: (msg, onUndo) => {
      toasts.push(msg);
      lastUndo = onUndo;
    },
  });

  try {
    const controller = createErrorNotebookController({
      getState: () => state,
      getMount: () => /** @type {any} */ (mount),
      getMainContainer: () => null,
      getToggleBtn: () => null,
      getDueAgendaMount: () => null,
      getDueTodayMount: () => null,
      todayISO: () => '2026-12-08',
      nowISO: () => '2026-12-08T12:00:00.000Z',
      persistAndRender: () => {},
      showToast: msg => toasts.push(msg),
      activateTab: () => {},
      mount: vnode => {
        capturedProps = vnode.props;
      },
      unmount: () => {},
    });

    controller.setActive(true);
    controller.renderView();
    assert.ok(capturedProps);

    capturedProps.onUpdateFlashcard('efc_u1', {
      statementSummary: 'Enunciado atualizado',
      difficulty: 'hard',
      tags: ['nova'],
    });
    assert.equal(state.errorFlashcards[0].statementSummary, 'Enunciado atualizado');
    assert.equal(state.errorFlashcards[0].difficulty, 'hard');
    assert.deepEqual(state.errorFlashcards[0].tags, ['nova']);

    capturedProps.onDeleteFlashcard('efc_u1');
    assert.equal(state.errorFlashcards.length, 0);
    assert.equal(typeof lastUndo, 'function');

    lastUndo?.();
    assert.equal(state.errorFlashcards.length, 1);
    assert.equal(state.errorFlashcards[0].id, 'efc_u1');
    assert.ok(toasts.includes('Exclusão do card desfeita.'));
  } finally {
    configureUndo(null);
  }
});

test('error-notebook-controller — registra tempo de revisão via sessionService e abre rascunho de questão/simulado', () => {
  const loggedSessions = /** @type {any[]} */ ([]);
  const toasts = /** @type {string[]} */ ([]);
  let capturedProps = /** @type {any} */ (null);
  const state = /** @type {any} */ ({
    subjects: [{ id: 's1', name: 'Português', topics: [{ id: 't1', name: 'Crase' }] }],
    questoes: [
      {
        id: 'q_err_1',
        date: '2026-12-10',
        subjectId: 's1',
        topicId: 't1',
        resolved: 10,
        correct: 7,
        banca: 'FGV',
        errorBreakdown: { pegadinha: 3 },
      },
    ],
    simulados: [
      {
        id: 'sim_1',
        nome: 'Simulado 1',
        date: '2026-12-11',
        correct: 8,
        total: 10,
        breakdown: [{ id: 'b1', subjectId: 's1', correct: 8, total: 10 }],
      },
    ],
    errorFlashcards: [],
    dismissedFlashcardDraftIds: [],
  });

  const controller = createErrorNotebookController({
    getState: () => state,
    getMount: () => /** @type {any} */ ({ hidden: true }),
    getMainContainer: () => null,
    getToggleBtn: () => null,
    getDueAgendaMount: () => null,
    getDueTodayMount: () => null,
    todayISO: () => '2026-12-16',
    nowISO: () => '2026-12-16T15:00:00.000Z',
    persistAndRender: () => {},
    showToast: msg => toasts.push(msg),
    activateTab: () => {},
    sessionService: {
      complete: payload => loggedSessions.push(payload),
    },
    mount: vnode => {
      capturedProps = vnode.props;
    },
    unmount: () => {},
  });

  controller.openForQuestion('q_err_1');
  assert.equal(controller.isActive(), true);
  assert.equal(capturedProps.externalDraft.questionId, 'q_err_1');
  assert.equal(capturedProps.externalDraft.banca, 'FGV');
  assert.equal(capturedProps.externalDraft.errorCategory, 'pegadinha');

  controller.openForSimulation('sim_1');
  assert.equal(capturedProps.externalDraft.simulationId, 'sim_1');
  assert.equal(capturedProps.externalDraft.subjectId, 's1');

  capturedProps.onLogReviewSessionTime(
    [{ subjectId: 's1', cardCount: 4, durationSeconds: 240 }],
    4
  );
  assert.equal(loggedSessions.length, 1);
  assert.equal(loggedSessions[0].type, 'review');
  assert.equal(loggedSessions[0].durationSeconds, 240);
  assert.ok(toasts.some(t => t.includes('4 min de revisão registrados no Extrato.')));

  capturedProps.onDismissDraft('q:q_err_1');
  assert.deepEqual(state.dismissedFlashcardDraftIds, ['q:q_err_1']);
});

test('error-notebook-controller — suspende/reativa cards e agenda revisão teórica sem duplicar', () => {
  const createdReviews = /** @type {any[]} */ ([]);
  const toasts = /** @type {string[]} */ ([]);
  let capturedProps = /** @type {any} */ (null);
  const card = createErrorFlashcard({
    id: 'efc_s1',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Gargalo recorrente.',
    correctConcept: 'Conceito base.',
    todayDate: '2026-12-16',
  });
  const state = /** @type {any} */ ({
    subjects: [{ id: 's1', name: 'Direito', topics: [{ id: 't1', name: 'Atos' }] }],
    questoes: [],
    simulados: [],
    reviewAgenda: [],
    errorFlashcards: [card],
  });

  const controller = createErrorNotebookController({
    getState: () => state,
    getMount: () => /** @type {any} */ ({ hidden: true }),
    getMainContainer: () => null,
    getToggleBtn: () => null,
    getDueAgendaMount: () => null,
    getDueTodayMount: () => null,
    todayISO: () => '2026-12-17',
    nowISO: () => '2026-12-17T10:00:00.000Z',
    persistAndRender: () => {},
    showToast: msg => toasts.push(msg),
    activateTab: () => {},
    reviewService: {
      createManualReview: input => {
        createdReviews.push(input);
        state.reviewAgenda.push({ ...input, id: 'rev_1', status: 'Pendente' });
      },
    },
    mount: vnode => {
      capturedProps = vnode.props;
    },
    unmount: () => {},
  });

  controller.setActive(true);
  controller.renderView();

  capturedProps.onSuspendFlashcard('efc_s1');
  assert.equal(state.errorFlashcards[0].status, 'suspended');
  assert.equal(state.errorFlashcards[0].suspendedAt, '2026-12-17');

  capturedProps.onResumeFlashcard('efc_s1');
  assert.equal(state.errorFlashcards[0].status, 'pending');
  assert.equal(state.errorFlashcards[0].suspendedAt, null);

  // Nota: sem perfil Pro ativo, o gate é chamado; em modo Demonstração, agenda na Agenda.
  const prevStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = /** @type {any} */ ({
    getItem: (/** @type {string} */ key) => (key === 'bb-premium-mode' ? 'demo' : null),
  });
  try {
    controller.renderView();
    capturedProps.onScheduleTopicReview(state.errorFlashcards[0]);
    assert.equal(createdReviews.length, 1);
    assert.equal(createdReviews[0].date, '2026-12-18');
    // 2ª chamada para o mesmo tópico não duplica revisão pendente
    capturedProps.onScheduleTopicReview(state.errorFlashcards[0]);
    assert.equal(createdReviews.length, 1);

    capturedProps.onImportFlashcards([
      {
        subjectId: 's1',
        topicId: 't1',
        statementSummary: 'Card importado {{c1::Cloze}}',
        questionType: 'cloze',
        correctConcept: 'Fundamento importado',
      },
    ]);
    assert.equal(state.errorFlashcards.length, 2);
    assert.equal(state.errorFlashcards[0].questionType, 'cloze');
  } finally {
    globalThis.sessionStorage = prevStorage;
  }
});

test('error-notebook-controller — aciona pruneOrphanedImages após extrato:cloud-provider concluir syncPendingCards', async () => {
  const doc = new EventTarget();
  const prunedCalls = [];
  const cardWithCloudPath = createErrorFlashcard({
    id: 'efc_keep',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Com print',
    correctConcept: 'Regra',
    imageId: 'eci_keep_1',
    todayDate: '2026-12-22',
  });
  cardWithCloudPath.imageCloudPath = 'u1/eci_keep_1';
  const state = /** @type {any} */ ({
    subjects: [{ id: 's1', name: 'Direito', topics: [{ id: 't1', name: 'Atos' }] }],
    questoes: [],
    errorFlashcards: [cardWithCloudPath],
  });

  createErrorNotebookController({
    getState: () => state,
    getMount: () => null,
    getMainContainer: () => null,
    getToggleBtn: () => null,
    getDueAgendaMount: () => null,
    getDueTodayMount: () => null,
    todayISO: () => '2026-12-22',
    nowISO: () => '2026-12-22T12:00:00.000Z',
    persistAndRender: () => {},
    showToast: () => {},
    activateTab: () => {},
    document: /** @type {any} */ (doc),
    imageStore: /** @type {any} */ ({
      saveImage: async () => true,
      loadImage: async () => null,
      deleteImage: async () => true,
    }),
  });

  const provider = {
    uploadMedia: async () => ({ success: false }),
    downloadMedia: async () => null,
    deleteMedia: async () => true,
    pruneMedia: async activeIds => {
      prunedCalls.push(activeIds);
      return 1;
    },
  };

  doc.dispatchEvent(new CustomEvent('extrato:cloud-provider', { detail: { provider } }));
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(prunedCalls, [['eci_keep_1']]);
});

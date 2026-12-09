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

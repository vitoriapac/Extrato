import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createUiState,
  pickHotPersistentState,
  pickPersistentState,
} from '../../src/state/state-boundaries.js';

test('estado de interface nasce separado dos dados persistentes', () => {
  const ui = createUiState();
  assert.equal(ui.onboarding.open, false);
  assert.equal(ui.openModal, null);
  assert.deepEqual(ui.previews, {});
});

test('persistência ignora filtros, modais e prévias transitórias', () => {
  const persisted = pickPersistentState({
    schemaVersion: 19,
    subjects: [],
    metas: { semanal: 5 },
    activeTab: 'metas',
    openModal: 'import',
    previews: { plan: {} },
  });
  assert.deepEqual(persisted, { schemaVersion: 19, subjects: [], metas: { semanal: 5 } });
});

test('linha nova ainda não registrada (unsaved) não é gravada; a registrada é', () => {
  const picked = pickPersistentState({
    simulados: [{ id: 'a', unsaved: true }, { id: 'b' }, { id: 'c', unsaved: undefined }],
    questoes: [{ id: 'q', unsaved: true }],
  });
  assert.deepEqual(
    picked.simulados.map(item => item.id),
    ['b', 'c']
  );
  assert.deepEqual(picked.questoes, []);
});

test('pickHotPersistentState remove coleções históricas frias preservando dados quentes', () => {
  const hot = pickHotPersistentState({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    archivedExamCycles: [{ id: 'c1' }],
    weeklyCloseSnapshots: [{ id: 'w1' }],
  });
  assert.deepEqual(hot.subjects, [{ id: 's1' }]);
  assert.deepEqual(hot.archivedExamCycles, []);
  assert.deepEqual(hot.weeklyCloseSnapshots, []);
});

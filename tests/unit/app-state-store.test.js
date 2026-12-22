import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppStateStore } from '../../src/state/app-state-store.js';

test('createAppStateStore — agenda gravação com debounce e atualiza updatedAt', (t, done) => {
  let written = null;
  let renderCalled = false;
  const dummyState = { count: 0, updatedAt: '' };

  const store = createAppStateStore({
    getState: () => dummyState,
    pickPersistentState: s => ({ count: s.count, updatedAt: s.updatedAt }),
    writeLocalState: v => {
      written = v;
    },
    readLocalState: () => null,
    STORAGE_KEY: 'test-key',
    nowISO: () => '2026-03-16T12:00:00Z',
    isDemoMode: () => false,
    rotateAutomaticBackup: async () => true,
    appContext: { storage: { writePersistent: async () => {} } },
    onRenderActive: () => {
      renderCalled = true;
    },
    showToast: () => {},
  });

  store.persistAndRender();

  assert.equal(renderCalled, true);
  assert.equal(dummyState.updatedAt, '2026-03-16T12:00:00Z');
  assert.match(written, /"count":0/);
  done();
});

test('createAppStateStore — executa transação atômica e defere gravações concorrentes', async () => {
  let transactionDone = false;
  const dummyState = { count: 1, updatedAt: '' };

  const store = createAppStateStore({
    getState: () => dummyState,
    pickPersistentState: s => s,
    writeLocalState: () => {},
    readLocalState: () => null,
    STORAGE_KEY: 'test-key',
    nowISO: () => '2026-03-16T12:00:00Z',
    isDemoMode: () => false,
    rotateAutomaticBackup: async () => true,
    appContext: { storage: { writePersistent: async () => {} } },
    onRenderActive: () => {},
    showToast: () => {},
  });

  const txPromise = store.enqueueStateTransaction(async () => {
    assert.equal(store.isTransactionActive(), true);
    // Chamada concorrente durante a transação
    store.scheduleSave();
    assert.equal(store.hasDeferredSave(), true);
    transactionDone = true;
    return 'ok';
  });

  const res = await txPromise;
  assert.equal(res, 'ok');
  assert.equal(transactionDone, true);
  assert.equal(store.isTransactionActive(), false);
});

test('createAppStateStore — backup usa o estado anterior em memória, não o localStorage parado', async () => {
  const backups = [];
  const state = { count: 0, updatedAt: '', lastBackupAt: null };
  const store = createAppStateStore({
    getState: () => state,
    pickPersistentState: s => ({ count: s.count }),
    // localStorage cheio: a escrita falha e a leitura devolve sempre a mesma cópia antiga.
    writeLocalState: () => false,
    readLocalState: () => '{"count":-1,"stale":true}',
    STORAGE_KEY: 'test-key',
    nowISO: () => '2026-03-16T12:00:00Z',
    isDemoMode: () => false,
    rotateAutomaticBackup: async previousRaw => (backups.push(previousRaw), true),
    writePersistentState: async () => true,
    showToast: () => {},
  });
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve, 400));
    await store.settleSaves();
  };
  store.markPersisted('{"count":0}');
  state.count = 1;
  store.scheduleSave();
  await settle();
  state.count = 2;
  store.scheduleSave();
  await settle();
  assert.deepEqual(backups, ['{"count":0}', '{"count":1}']);
});

test('createAppStateStore — rotação de backup usa pickHotPersistentState no localStorage quando payload > 1.5MB', async () => {
  const localWrites = [];
  const largeCold = 'x'.repeat(1_600_000);
  const state = {
    subjects: [{ id: 's1' }],
    archivedExamCycles: [{ id: 'c1', blob: largeCold }],
    lastBackupAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z',
  };

  const store = createAppStateStore({
    getState: () => state,
    pickPersistentState: s => s,
    pickHotPersistentState: s => ({ ...s, archivedExamCycles: [] }),
    writeLocalState: v => {
      localWrites.push(v);
      return true;
    },
    readLocalState: () => null,
    STORAGE_KEY: 'test-key',
    nowISO: () => '2026-12-22T01:00:00.000Z',
    isDemoMode: () => false,
    rotateAutomaticBackup: async () => true,
    writePersistentState: async () => true,
    showToast: () => {},
  });

  await store.saveState(JSON.stringify(state), '{"subjects":[]}', true);
  assert.equal(localWrites.length, 1);
  assert.ok(localWrites[0].length < 1_000);
  assert.deepEqual(JSON.parse(localWrites[0]).archivedExamCycles, []);
});

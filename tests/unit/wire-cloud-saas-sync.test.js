import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CLOUD_PROVIDER_EVENT,
  CLOUD_RESTORE_VERSION_EVENT,
  CLOUD_SYNC_NOW_EVENT,
  readCurrentPersistentState,
  wireCloudSaaSSync,
} from '../../src/bootstrap/wire-cloud-saas-sync.ts';

function setup({ remote = null, valid = true, disabled = false } = {}) {
  const document = new EventTarget();
  const calls = { pushes: [], flushes: [], applied: [], backups: 0, notes: [], unbinds: 0 };
  let localState = /** @type {any} */ ({
    schemaVersion: 24,
    updatedAt: '2026-12-01T10:00:00Z',
    v: 'local',
  });

  const provider = {
    cancelScheduledPush() {},
    schedulePush: state => calls.pushes.push(state),
    flushPendingSync: async state => calls.flushes.push(state),
    bindWindowEvents: () => () => calls.unbinds++,
    async reconcileWithRemote({ onRemoteStateApplied, onBackupBeforeApply, localState: local }) {
      if (!remote) return false;
      await onBackupBeforeApply(local);
      await onRemoteStateApplied(remote);
      return true;
    },
  };

  const sync = wireCloudSaaSSync({
    document: /** @type {any} */ (document),
    isDisabled: () => disabled,
    getPersistentState: () => localState,
    validate: state =>
      valid
        ? { valid: true, normalized: /** @type {any} */ (state) }
        : { valid: false, message: 'x' },
    applyRemoteState: normalized => {
      calls.applied.push(normalized);
      localState = /** @type {any} */ (normalized);
      sync.onLocalSave(); // aplicar salva localmente, como persistAndRender
      return true;
    },
    createSafetyBackup: () => calls.backups++,
    notify: message => calls.notes.push(message),
  });

  const publish = p =>
    document.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider: p } }));
  const tick = () => new Promise(resolve => setImmediate(resolve));
  return { document, provider, sync, calls, publish, tick };
}

test('wireCloudSaaSSync — sem provedor não envia nada', () => {
  const { sync, calls } = setup();
  sync.onLocalSave();
  assert.equal(calls.pushes.length, 0);
});

test('wireCloudSaaSSync — login com nuvem mais antiga envia o estado local e agenda a cada salvamento', async () => {
  const { sync, calls, publish, provider, tick } = setup();
  publish(provider);
  await tick();
  assert.equal(calls.flushes.length, 1, 'envia o local quando não há nada mais novo na nuvem');
  sync.onLocalSave();
  assert.equal(calls.pushes.length, 1);

  publish(null);
  assert.equal(calls.unbinds, 1, 'logout desliga os eventos de janela');
  sync.onLocalSave();
  assert.equal(calls.pushes.length, 1, 'depois do logout não envia');
});

test('wireCloudSaaSSync — nuvem mais nova: backup local, aplica e não reenvia o que acabou de baixar', async () => {
  const remote = { schemaVersion: 24, v: 'remote' };
  const { calls, publish, provider, tick } = setup({ remote });
  publish(provider);
  await tick();
  assert.equal(calls.backups, 1);
  assert.deepEqual(calls.applied, [remote]);
  assert.equal(calls.pushes.length, 0, 'salvamento do estado aplicado não volta para a nuvem');
  assert.equal(calls.flushes.length, 0);
});

test('wireCloudSaaSSync — estado remoto inválido não é aplicado nem sobrescrito', async () => {
  const { calls, publish, provider, tick } = setup({ remote: { bad: true }, valid: false });
  publish(provider);
  await tick();
  assert.equal(calls.applied.length, 0);
  assert.equal(
    calls.flushes.length,
    0,
    'não envia o local por cima de uma nuvem que não conseguiu ler'
  );
  assert.match(calls.notes[0], /rejeitados/);
});

test('wireCloudSaaSSync — demonstração ignora o provedor; botão sincronizar reconcilia', async () => {
  const demo = setup({ disabled: true });
  demo.publish(demo.provider);
  demo.sync.onLocalSave();
  assert.equal(demo.calls.pushes.length, 0);

  const { calls, publish, provider, document, tick } = setup();
  publish(provider);
  await tick();
  document.dispatchEvent(new CustomEvent(CLOUD_SYNC_NOW_EVENT));
  await tick();
  assert.equal(calls.flushes.length, 2);
});

test('wireCloudSaaSSync — restaurar versão faz backup, aplica, não reenvia pelo salvamento e envia como atual', async () => {
  const { document, calls, publish, provider, tick } = setup();
  publish(provider);
  await tick();
  const flushesBefore = calls.flushes.length;
  const pushesBefore = calls.pushes.length;
  /** @type {boolean | null} */
  let result = null;
  document.dispatchEvent(
    new CustomEvent(CLOUD_RESTORE_VERSION_EVENT, {
      detail: {
        state: { schemaVersion: 24, v: 'ontem' },
        label: '09/12, às 08:00',
        done: ok => (result = ok),
      },
    })
  );
  await tick();
  assert.equal(result, true);
  assert.equal(calls.backups, 1, 'backup automático antes de substituir');
  assert.deepEqual(calls.applied.at(-1), { schemaVersion: 24, v: 'ontem' });
  assert.equal(calls.pushes.length, pushesBefore, 'o salvamento da aplicação não agenda envio');
  assert.equal(
    calls.flushes.length,
    flushesBefore + 1,
    'a versão restaurada vira a atual na nuvem'
  );
  assert.match(calls.notes.at(-1), /restaurados para a cópia de 09\/12/);
});

test('wireCloudSaaSSync — versão inválida não toca nos dados locais', async () => {
  const { document, calls } = setup({ valid: false });
  /** @type {boolean | null} */
  let result = null;
  document.dispatchEvent(
    new CustomEvent(CLOUD_RESTORE_VERSION_EVENT, {
      detail: { state: {}, label: 'x', done: ok => (result = ok) },
    })
  );
  assert.equal(result, false);
  assert.equal(calls.backups, 0);
  assert.equal(calls.applied.length, 0);
});

test('resumo atual: a fiação responde com as contagens do estado deste aparelho', async () => {
  const { wireCloudSaaSSync, readCurrentCloudSummary } =
    await import('../../src/bootstrap/wire-cloud-saas-sync.js');
  const doc = new EventTarget();
  wireCloudSaaSSync({
    document: /** @type {any} */ (doc),
    isDisabled: () => false,
    getPersistentState: () =>
      /** @type {any} */ ({
        subjects: [{ id: 's', topics: [{ id: 't1' }, { id: 't2' }] }],
        questoes: [{ resolved: 30 }],
      }),
    validate: () => ({ valid: true }),
    applyRemoteState: () => true,
    createSafetyBackup: () => null,
    notify: () => {},
  });
  assert.deepEqual(readCurrentCloudSummary(/** @type {any} */ (doc)), {
    subjects: 1,
    topics: 2,
    sessions: 0,
    questions: 30,
  });
});

test('wireCloudSaaSSync — ignora schedulePush redundante quando apenas updatedAt mudou', async () => {
  const remoteState = { schemaVersion: 24, updatedAt: '2026-12-20T10:00:00Z', v: 'remote' };
  const { sync, calls, publish, provider, tick } = setup({ remote: remoteState });
  publish(provider);
  await tick();
  assert.equal(calls.applied.length, 1);

  // Mesmo conteúdo, apenas updatedAt atualizado pelo salvamento local
  remoteState.updatedAt = '2026-12-20T10:01:00Z';
  sync.onLocalSave();
  assert.equal(calls.pushes.length, 0);

  // Alteração real no conteúdo agenda envio normalmente
  remoteState.v = 'remote-edited';
  sync.onLocalSave();
  assert.equal(calls.pushes.length, 1);
});

test('wireCloudSaaSSync — envia pendência mesclada após pull e reutiliza pré-serializado sem updatedAt', async () => {
  const doc = new EventTarget();
  let state = /** @type {any} */ ({ schemaVersion: 42, subjects: [{ id: 's1' }], updatedAt: 't1' });
  let pending = true;
  const flushed = [];
  const scheduled = [];

  const provider = /** @type {any} */ ({
    setReplaceConfirmer() {},
    bindWindowEvents() {
      return () => {};
    },
    cancelScheduledPush() {},
    hasPendingSync() {
      return pending;
    },
    async reconcileWithRemote({ onRemoteStateApplied }) {
      await onRemoteStateApplied({ schemaVersion: 42, subjects: [{ id: 's1' }], updatedAt: 't2' });
      return true;
    },
    async flushPendingSync(current) {
      flushed.push(current);
      pending = false;
      return { success: true };
    },
    schedulePush(current) {
      scheduled.push(current);
    },
  });

  const sync = wireCloudSaaSSync({
    document: /** @type {any} */ (doc),
    isDisabled: () => false,
    getPersistentState: () => state,
    validate: raw => ({ valid: true, normalized: /** @type {any} */ (raw) }),
    applyRemoteState: next => {
      state = next;
      return true;
    },
    createSafetyBackup: () => true,
    notify: () => {},
  });

  doc.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider } }));
  await new Promise(resolve => setTimeout(resolve, 10));

  assert.equal(flushed.length, 1);
  // Mesmo pré-serializado com updatedAt e activeTimer diferentes não dispara novo schedulePush
  sync.onLocalSave(
    JSON.stringify({
      schemaVersion: 42,
      subjects: [{ id: 's1' }],
      updatedAt: 't3',
      activeTimer: { running: true, elapsedSeconds: 42 },
    })
  );
  assert.equal(scheduled.length, 0);
});

test('readCurrentPersistentState retorna o estado completo em memória incluindo coleções frias', () => {
  const doc = new EventTarget();
  const fullState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    archivedExamCycles: [{ id: 'cyc1' }],
    weeklyCloseSnapshots: [{ id: 'snap1' }],
  });
  wireCloudSaaSSync({
    document: /** @type {any} */ (doc),
    isDisabled: () => false,
    getPersistentState: () => fullState,
    validate: raw => ({ valid: true, normalized: /** @type {any} */ (raw) }),
    applyRemoteState: () => true,
    createSafetyBackup: () => null,
    notify: () => {},
  });
  const live = readCurrentPersistentState(/** @type {any} */ (doc));
  assert.equal(live, fullState);
  assert.equal(live?.archivedExamCycles?.length, 1);
  assert.equal(live?.weeklyCloseSnapshots?.length, 1);
  assert.equal(readCurrentPersistentState(null), null);
});

test('wireCloudSaaSSync — merge_conflict_deferred não sobrescreve a nuvem', async () => {
  const doc = new EventTarget();
  let flushes = 0;
  const provider = /** @type {any} */ ({
    setReplaceConfirmer() {},
    bindWindowEvents: () => () => {},
    cancelScheduledPush() {},
    hasPendingSync: () => true,
    async reconcileWithRemote() {
      throw new Error('merge_conflict_deferred');
    },
    async flushPendingSync() {
      flushes += 1;
      return { success: true };
    },
    schedulePush() {},
  });
  wireCloudSaaSSync({
    document: /** @type {any} */ (doc),
    isDisabled: () => false,
    getPersistentState: () => /** @type {any} */ ({ schemaVersion: 42 }),
    validate: raw => ({ valid: true, normalized: /** @type {any} */ (raw) }),
    applyRemoteState: () => true,
    createSafetyBackup: () => true,
    notify: () => {},
  });
  doc.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider } }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(flushes, 0);
});

test('wireCloudSaaSSync — onLocalChangesArchived emite apenas um aviso mencionando backup automático', async () => {
  const doc = new EventTarget();
  const notes = [];
  const provider = /** @type {any} */ ({
    setReplaceConfirmer() {},
    bindWindowEvents: () => () => {},
    cancelScheduledPush() {},
    hasPendingSync: () => false,
    async reconcileWithRemote({ onRemoteStateApplied, onLocalChangesArchived }) {
      await onRemoteStateApplied({ schemaVersion: 42, subjects: [{ id: 's1' }] });
      onLocalChangesArchived?.();
      return true;
    },
    async flushPendingSync() {
      return { success: true };
    },
    schedulePush() {},
  });
  wireCloudSaaSSync({
    document: /** @type {any} */ (doc),
    isDisabled: () => false,
    getPersistentState: () => /** @type {any} */ ({ schemaVersion: 42 }),
    validate: raw => ({ valid: true, normalized: /** @type {any} */ (raw) }),
    applyRemoteState: () => true,
    createSafetyBackup: () => true,
    notify: msg => notes.push(msg),
  });
  doc.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider } }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(notes.length, 1);
  assert.match(notes[0], /backup automático/);
});

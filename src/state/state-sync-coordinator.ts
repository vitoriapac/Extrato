import type { BackupValidationResult } from '../storage/backup-validator.js';
import type { RotateAutomaticBackupOptions } from '../storage/backup-restore-controller.js';
import type { AppState } from '../core/types.js';
import { structuredCloneSafe } from '../core/utils.js';
import { createAppStateStore } from './app-state-store.js';
import { loadPersistedState } from './load-persisted-state.js';
import { pickHotPersistentState, pickPersistentState } from './state-boundaries.js';

export interface StateSyncCoordinatorOptions {
  instanceId: string;
  isDemoMode: boolean;
  storageKey: string;
  backupIndexKey: string;
  modeFlashKey: string;
  currentSchemaVersion: number;
  storageManager: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<boolean>;
  };
  readLocalState: (key?: string) => string | null;
  writeLocalState: (value: string, key?: string) => boolean;
  validateBackupData: (raw: unknown) => BackupValidationResult;
  sha256: (value: string) => Promise<string | null>;
  rotateAutomaticBackup: (
    previousRaw: string | null,
    options?: RotateAutomaticBackupOptions
  ) => Promise<boolean>;
  nowISO: () => string;
  getState: () => AppState;
  setState: (next: AppState) => void;
  ensureStateDefaults: () => void;
  observePlanningCapacity: () => void;
  restoreTimerFromState: () => void;
  render: () => void;
  flashSaved: () => void;
  showToast: (message: string) => void;
  sessionStorage?: Storage;
  beforePersist?: (state: AppState) => void;
}

export function createStateSyncCoordinator(options: StateSyncCoordinatorOptions) {
  const {
    instanceId,
    isDemoMode,
    storageKey,
    backupIndexKey,
    modeFlashKey,
    currentSchemaVersion,
    storageManager,
    readLocalState,
    writeLocalState,
    validateBackupData,
    sha256,
    rotateAutomaticBackup,
    nowISO,
    getState,
    setState,
    ensureStateDefaults,
    observePlanningCapacity,
    restoreTimerFromState,
    render,
    flashSaved,
    showToast,
    sessionStorage: sessionStore = typeof sessionStorage !== 'undefined'
      ? sessionStorage
      : undefined,
  } = options;

  const stateChannel =
    !isDemoMode && typeof BroadcastChannel === 'function'
      ? new BroadcastChannel('extrato-estudos-state')
      : null;

  let applyingRemoteState = false;
  let persistenceBlocked = false;

  function isPersistenceBlocked() {
    return persistenceBlocked;
  }

  function setPersistenceBlocked(blocked: boolean) {
    persistenceBlocked = blocked;
  }

  function normalizeAndValidateState(raw: unknown) {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : structuredCloneSafe(raw);
    const validation = validateBackupData(parsed);
    if (validation.valid === false) throw new Error(validation.message);
    return validation.normalized;
  }

  function notifyRemoteState(serialized: string, updatedAt?: string | null) {
    if (!applyingRemoteState) {
      const nextUpdatedAt =
        updatedAt !== undefined ? updatedAt : (getState().updatedAt as string | undefined) || null;
      // Payloads grandes (>250 KB) evitam clonar megabytes via postMessage; a outra aba lê do IndexedDB.
      stateChannel?.postMessage(
        serialized.length > 250_000
          ? { source: instanceId, updatedAt: nextUpdatedAt }
          : { source: instanceId, serialized, updatedAt: nextUpdatedAt }
      );
    }
  }

  const appStateStore = createAppStateStore({
    getState,
    pickPersistentState,
    pickHotPersistentState,
    writeLocalState,
    readLocalState,
    STORAGE_KEY: storageKey,
    nowISO,
    isDemoMode: () => isDemoMode,
    isPersistenceBlocked: () => persistenceBlocked,
    rotateAutomaticBackup,
    writePersistentState: serialized => storageManager.set(storageKey, serialized),
    notifyRemoteState: serialized => notifyRemoteState(serialized),
    onSaved: () => flashSaved(),
    showToast,
    beforePersist: options.beforePersist,
  });

  stateChannel?.addEventListener('message', async event => {
    const message = event.data;
    if (!message || message.source === instanceId) return;
    const remoteTime = Date.parse(message.updatedAt || 0) || 0;
    const localTime = Date.parse(String(getState().updatedAt || 0)) || 0;
    if (remoteTime <= localTime) return;
    try {
      const serialized =
        typeof message.serialized === 'string'
          ? message.serialized
          : await storageManager.get(storageKey);
      if (typeof serialized !== 'string' || !serialized) return;
      const parsedState = normalizeAndValidateState(serialized);
      applyingRemoteState = true;
      setState(parsedState);
      ensureStateDefaults();
      observePlanningCapacity();
      restoreTimerFromState();
      const localPayload =
        serialized.length > 1_500_000
          ? JSON.stringify(
              pickHotPersistentState(parsedState as unknown as Record<string, unknown>)
            )
          : serialized;
      writeLocalState(localPayload);
      appStateStore.markPersisted(serialized);
      persistenceBlocked = false;
      render();
      showToast('Dados atualizados por outra aba.');
    } catch (error) {
      console.warn('Atualizacao de outra aba ignorada', error);
    } finally {
      applyingRemoteState = false;
    }
  });

  async function loadState() {
    let loadWarning = '';
    try {
      const result = await loadPersistedState({
        storage: storageManager,
        storageKey,
        backupIndexKey,
        currentSchemaVersion,
        normalize: normalizeAndValidateState,
        serialize: value => JSON.stringify(pickPersistentState(value)),
        sha256,
      });
      appStateStore.markPersisted(result.persisted);
      if (result.state) setState(result.state);
      persistenceBlocked = result.blocked;
      loadWarning = result.warning;
      // Estado principal ilegível (recuperado de backup ou bloqueado): conta no painel de saúde dos dados.
      if (result.warning) {
        globalThis.document?.dispatchEvent(
          new CustomEvent('extrato:telemetry', {
            detail: {
              event: 'data_state_unreadable',
              properties: {
                featureKey: 'local_state',
                recovered: Boolean(result.state),
                blocked: result.blocked,
              },
            },
          })
        );
      }
    } catch (e) {
      console.error('Erro ao carregar estado salvo', e);
      loadWarning =
        'Não foi possível carregar os dados salvos. O aplicativo iniciou com os dados padrão; importe um backup se necessário.';
    }
    ensureStateDefaults();
    observePlanningCapacity();
    restoreTimerFromState();
    render();
    let modeMessage = '';
    try {
      modeMessage = sessionStore?.getItem(modeFlashKey) || '';
      sessionStore?.removeItem(modeFlashKey);
    } catch (error) {}
    if (loadWarning) showToast(loadWarning);
    else if (modeMessage) showToast(modeMessage);
  }

  return {
    appStateStore,
    scheduleSave: (options?: { silent?: boolean }) => appStateStore.scheduleSave(options),
    enqueueStateTransaction: (task: () => any) => appStateStore.enqueueStateTransaction(task),
    isPersistenceBlocked,
    setPersistenceBlocked,
    normalizeAndValidateState,
    notifyRemoteState,
    loadState,
  };
}

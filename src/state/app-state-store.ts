import type { AppState } from '../core/types.js';

export interface AppStateStoreOptions {
  getState: () => any;
  pickPersistentState: (state: any) => any;
  pickHotPersistentState?: (state: Record<string, unknown>) => Record<string, unknown>;
  writeLocalState: (value: string, key?: string) => boolean | void;
  readLocalState: (key?: string) => string | null;
  STORAGE_KEY: string;
  nowISO: () => string;
  isDemoMode: () => boolean;
  /** true enquanto os dados salvos não puderam ser lidos: nenhuma gravação os substitui. */
  isPersistenceBlocked?: () => boolean;
  rotateAutomaticBackup: (previousRaw: string) => Promise<boolean>;
  appContext?: any;
  writePersistentState?: (serialized: string) => Promise<boolean>;
  notifyRemoteState?: (serialized: string) => void;
  onSaved?: () => void;
  onRenderActive?: () => void;
  showToast: (msg: string) => void;
  /** Ajusta o estado antes de cada serialização (ex.: cópia da prova em foco). */
  beforePersist?: (state: AppState) => void;
}

export function createAppStateStore(opts: AppStateStoreOptions) {
  let saveTimeout: any = null;
  let saveQueue: Promise<any> = Promise.resolve();
  let pendingSave: { serialized: string; previousRaw: string | null; notify: boolean } | null =
    null;
  // Um aviso "Salvo" pedido por qualquer gravação agrupada vale para o grupo inteiro.
  let pendingNotify = false;
  let stateTransactionActive = false;
  let transactionDeferredSave = false;
  // The previous state for automatic backups comes from memory: a full localStorage stops
  // updating silently, and reading it back would back up the same old copy every day.
  let lastSerialized: string | null = null;
  const serialize = (state = opts.getState()) => {
    opts.beforePersist?.(state);
    return JSON.stringify(opts.pickPersistentState(state));
  };
  const previousSnapshot = () => lastSerialized ?? opts.readLocalState(opts.STORAGE_KEY);
  const blocked = () => {
    if (!opts.isPersistenceBlocked?.()) return false;
    opts.showToast(
      'Alteração não salva: os dados anteriores não puderam ser lidos. Importe um backup para voltar a salvar.'
    );
    return true;
  };

  async function enqueueSave(
    serialized: string,
    previousRaw: string | null = null,
    notify = true
  ): Promise<any> {
    pendingSave = { serialized, previousRaw, notify: Boolean(pendingSave?.notify || notify) };
    saveQueue = saveQueue
      .then(async () => {
        while (pendingSave) {
          const job = pendingSave;
          pendingSave = null;
          await saveState(job.serialized, job.previousRaw, job.notify);
        }
      })
      .catch(error => {
        console.error('Falha na fila de gravação', error);
        opts.showToast(
          'Não foi possível concluir a gravação. Exporte um backup para proteger seus dados.'
        );
      });
    return saveQueue;
  }

  const writeLocalBounded = (state: any, serialized: string) => {
    const localPayload =
      serialized.length > 1_500_000 && typeof opts.pickHotPersistentState === 'function'
        ? JSON.stringify(opts.pickHotPersistentState(state))
        : serialized;
    opts.writeLocalState(localPayload);
  };

  /** `silent` grava sem acender o aviso "Salvo": reconciliações feitas durante a renderização. */
  function scheduleSave(options: { silent?: boolean } = {}): void {
    const notify = !options.silent;
    const state = opts.getState();
    if (stateTransactionActive) {
      state.updatedAt = opts.nowISO();
      transactionDeferredSave = true;
      pendingNotify = pendingNotify || notify;
      return;
    }
    if (blocked()) return;
    const previousRaw = previousSnapshot();
    state.updatedAt = opts.nowISO();
    const serialized = serialize(state);
    lastSerialized = serialized;
    writeLocalBounded(state, serialized);
    clearTimeout(saveTimeout);
    pendingNotify = pendingNotify || notify;
    saveTimeout = setTimeout(() => {
      const flash = pendingNotify;
      pendingNotify = false;
      enqueueSave(serialized, previousRaw, flash);
    }, 350);
  }

  function persistAndRender(): void {
    if (opts.onRenderActive) {
      opts.onRenderActive();
    }
    scheduleSave();
  }

  function enqueueStateTransaction<T>(task: () => Promise<T>): Promise<T> {
    clearTimeout(saveTimeout);
    saveTimeout = null;
    const state = opts.getState();
    const previousRaw = previousSnapshot();
    lastSerialized = serialize(state);
    const flush = enqueueSave(lastSerialized, previousRaw);
    const result = flush.then(async () => {
      stateTransactionActive = true;
      try {
        return await task();
      } finally {
        stateTransactionActive = false;
        if (transactionDeferredSave) {
          transactionDeferredSave = false;
          scheduleSave({ silent: !pendingNotify });
        }
      }
    });
    saveQueue = result.catch(() => {});
    return result;
  }

  async function saveState(
    serialized: string = serialize(),
    previousRaw: string | null = null,
    notify = true
  ): Promise<void> {
    if (blocked()) return;
    const state = opts.getState();
    try {
      let backupWarning = false;
      const lastBackup = state.lastBackupAt ? Date.parse(state.lastBackupAt) : 0;
      if (!opts.isDemoMode() && previousRaw && Date.now() - lastBackup >= 24 * 60 * 60 * 1000) {
        const backupSuccess = await opts.rotateAutomaticBackup(previousRaw);
        if (backupSuccess) {
          state.lastBackupAt = opts.nowISO();
          serialized = serialize(state);
          lastSerialized = serialized;
          writeLocalBounded(state, serialized);
        } else {
          backupWarning = true;
        }
      }

      let success = true;
      if (typeof opts.writePersistentState === 'function') {
        success = await opts.writePersistentState(serialized);
      } else if (opts.appContext?.storage?.writePersistent) {
        await opts.appContext.storage.writePersistent(serialized);
        success = true;
      }

      if (success) {
        if (typeof opts.notifyRemoteState === 'function') {
          opts.notifyRemoteState(serialized);
        }
        if (notify && typeof opts.onSaved === 'function') {
          opts.onSaved();
        }
        if (backupWarning) {
          opts.showToast(
            'Os dados atuais foram salvos, mas o backup automático não pôde ser atualizado. Exporte um backup manual.'
          );
        }
      } else {
        opts.showToast('Não foi possível salvar. Exporte um backup para proteger seus dados.');
      }
    } catch (error) {
      console.error('Erro ao salvar estado', error);
      opts.showToast('Não foi possível salvar. Exporte um backup para proteger seus dados.');
    }
  }

  function cancelPendingSave(): void {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    pendingSave = null;
  }

  async function settleSaves(): Promise<void> {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    await saveQueue;
  }

  async function flushSaves(): Promise<void> {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
      const state = opts.getState();
      const previousRaw = previousSnapshot();
      const serialized = serialize(state);
      lastSerialized = serialized;
      await enqueueSave(serialized, previousRaw);
    }
    await saveQueue;
  }

  return {
    scheduleSave,
    persistAndRender,
    enqueueStateTransaction,
    saveState,
    cancelPendingSave,
    settleSaves,
    flushSaves,
    markPersisted: (serialized: string | null) => {
      lastSerialized = serialized;
    },
    getLastSerialized: () => lastSerialized,
    isTransactionActive: () => stateTransactionActive,
    hasDeferredSave: () => transactionDeferredSave,
  };
}

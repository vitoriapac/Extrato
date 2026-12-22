import type { AppState } from '../core/types.js';
import type { StorageProvider } from '../storage/storage-provider.js';
import type { RotateAutomaticBackupOptions } from '../storage/backup-restore-controller.js';
import type { BackupValidationSuccess } from '../storage/backup-validator.js';
import {
  STORAGE_KEY,
  BACKUP_KEY,
  BACKUP_INDEX_KEY,
  AUTOMATIC_BACKUP_SLOTS,
  CURRENT_SCHEMA_VERSION,
  DEMO_STORAGE_KEY,
} from '../state/schema.js';
import { createDefaultState } from '../state/defaults.js';
import { pickPersistentState } from '../state/state-boundaries.js';
import { backupSummary } from '../storage/backup-validator.js';
import { serializeBackup, backupFileName } from '../storage/backup-service.js';
import { createErrorCardImageStore } from '../storage/error-card-image-store.js';
import {
  extractMediaBundleFromParsedBackup,
  restoreMediaBundleToImageStore,
  serializeBackupWithMedia,
} from '../storage/error-card-media-bundle.js';
import {
  calculateSha256,
  rotateAutomaticBackup as rotateAutomaticBackupService,
  createBackupValidator,
  createBackupRestoreCoordinator,
} from '../storage/backup-restore-controller.js';
import { createStateSyncCoordinator } from '../state/state-sync-coordinator.js';
import { syncExamProfiles } from '../application/exams/exam-profiles-sync.js';
import { createBackupModalController } from '../ui/controllers/backup-modal-controller.js';
import { createRemoteSyncProvider } from '../storage/remote-sync-provider.js';
import { createRemoteSyncController } from '../ui/controllers/remote-sync-controller.js';
import { createDemoController } from '../ui/controllers/demo-controller.js';
import { CLOUD_MEDIA_RESTORED_EVENT, wireCloudSaaSSync } from './wire-cloud-saas-sync.js';
import { enterDemoMode, exitDemoMode, resetDemoMode } from '../application/demo/demo-mode.js';
import { ensurePersistentStorage } from '../storage/persistent-storage.js';

export interface WireStorageAndSyncDeps {
  /** Depois de qualquer alteração de dados que agenda salvamento (ex.: conferir conquistas). */
  onStateChanged?: () => void;
  document: Document;
  window: Window & typeof globalThis;
  instanceId: string;
  isDemoMode: boolean;
  modeFlashKey: string;
  storageManager: StorageProvider;
  appContext: { storage: StorageProvider };
  migrateState: (raw: unknown) => AppState;
  nowISO: () => string;
  todayISO: () => string;
  getState: () => AppState;
  setState: (next: AppState) => void;
  ensureStateDefaults: () => void;
  observePlanningCapacity: () => void;
  restoreTimerFromState: () => void;
  render: (scope?: string) => void;
  persistAndRender: () => void;
  activateTab: (tabName: string, updateHash?: boolean) => void;
  flashSaved: (durationMs?: number) => void;
  showToast: (message: string, durationMs?: number) => void;
  showConfirm: (
    message: string,
    onConfirm: (value?: unknown) => void,
    onCancel?: () => void,
    options?: Record<string, unknown>
  ) => void;
  showPrompt: (
    message: string,
    options: Record<string, unknown>,
    onConfirm: (value?: unknown) => void,
    onCancel?: () => void
  ) => void;
}

export function wireStorageAndSync(deps: WireStorageAndSyncDeps) {
  let suppressBeforeUnloadSave = false;
  let persistentStorageRequested = false;

  const sha256 = (value: string) => calculateSha256(value);
  const rotateAutomaticBackup = (
    previousRaw: string | null,
    options: RotateAutomaticBackupOptions = {}
  ) => rotateAutomaticBackupService(previousRaw, options, deps.storageManager);

  const validateBackupData = createBackupValidator({
    ensureDefaults: candidate => {
      const previous = deps.getState();
      try {
        deps.setState(candidate);
        deps.ensureStateDefaults();
      } finally {
        deps.setState(previous);
      }
    },
    migrateState: deps.migrateState,
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
  });

  const stateSyncCoordinator = createStateSyncCoordinator({
    instanceId: deps.instanceId,
    isDemoMode: deps.isDemoMode,
    storageKey: STORAGE_KEY,
    backupIndexKey: BACKUP_INDEX_KEY,
    modeFlashKey: deps.modeFlashKey,
    currentSchemaVersion: CURRENT_SCHEMA_VERSION,
    storageManager: deps.storageManager,
    readLocalState: (key = STORAGE_KEY) => deps.appContext.storage.readLocal(key),
    writeLocalState: (value: string, key = STORAGE_KEY) =>
      deps.appContext.storage.writeLocal(key, value),
    validateBackupData,
    sha256,
    rotateAutomaticBackup,
    nowISO: deps.nowISO,
    getState: deps.getState,
    beforePersist: state => syncExamProfiles(state, deps.todayISO()),
    setState: deps.setState,
    ensureStateDefaults: deps.ensureStateDefaults,
    observePlanningCapacity: deps.observePlanningCapacity,
    restoreTimerFromState: deps.restoreTimerFromState,
    render: () => {
      deps.render();
      demoController?.sync();
    },
    flashSaved: () => deps.flashSaved(),
    showToast: deps.showToast,
  });

  const backupRestoreCoordinator = createBackupRestoreCoordinator({
    getState: deps.getState,
    setState: deps.setState,
    ensureStateDefaults: deps.ensureStateDefaults,
    restoreTimerFromState: deps.restoreTimerFromState,
    setPersistenceBlocked: blocked => stateSyncCoordinator.setPersistenceBlocked(blocked),
    isPersistenceBlocked: () => stateSyncCoordinator.isPersistenceBlocked(),
    persistAndRender: deps.persistAndRender,
    render: () => deps.render(),
    showToast: deps.showToast,
  });

  const errorCardImageStore = createErrorCardImageStore();

  createBackupModalController({
    document: deps.document,
    window: deps.window,
    storage: {
      get: key => deps.storageManager.get(key),
      remove: key => deps.appContext.storage.remove(key),
    },
    storageKeys: {
      storageKey: STORAGE_KEY,
      backupKey: BACKUP_KEY,
      backupIndexKey: BACKUP_INDEX_KEY,
      automaticSlots: AUTOMATIC_BACKUP_SLOTS,
    },
    sha256: sha256 as (text: string) => Promise<string>,
    validate: validateBackupData,
    serialize: serializeBackup,
    serializeAsync: state => serializeBackupWithMedia(state, errorCardImageStore, serializeBackup),
    fileName: backupFileName,
    summary: backupSummary,
    getState: deps.getState,
    getDate: deps.todayISO,
    notify: deps.showToast,
    showConfirm: deps.showConfirm,
    showPrompt: deps.showPrompt,
    isDemoMode: () => deps.isDemoMode,
    onApplyBackup: backupRestoreCoordinator.applyImportedBackup,
    onRestoreMediaFromRaw: async parsedRaw => {
      const bundle = extractMediaBundleFromParsedBackup(parsedRaw);
      if (bundle.size > 0) {
        await restoreMediaBundleToImageStore(bundle, errorCardImageStore);
        deps.document.dispatchEvent(new CustomEvent(CLOUD_MEDIA_RESTORED_EVENT));
      }
    },
    onExported: () => {
      deps.getState().lastExportAt = deps.nowISO();
      deps.persistAndRender();
    },
    onResetComplete: () => {
      deps.setState(createDefaultState());
      deps.ensureStateDefaults();
      suppressBeforeUnloadSave = true;
      location.reload();
    },
  }).mount();

  const remoteSyncProvider = createRemoteSyncProvider({
    fetch: deps.window.fetch.bind(deps.window),
    origin: location.origin,
  });
  createRemoteSyncController({
    document: deps.document,
    window: deps.window,
    provider: remoteSyncProvider,
    getState: () => pickPersistentState(deps.getState()),
    validate: validateBackupData,
    describe: ({ normalized, version }: BackupValidationSuccess) =>
      backupSummary(normalized, version),
    confirm: deps.showConfirm,
    createSnapshot: () =>
      rotateAutomaticBackup(JSON.stringify(pickPersistentState(deps.getState()))),
    onImported: backupRestoreCoordinator.applyImportedBackup,
    notify: deps.showToast,
    isDisabled: () => deps.isDemoMode,
  }).mount();

  const cloudSaaSSync = wireCloudSaaSSync({
    document: deps.document,
    isDisabled: () => deps.isDemoMode,
    getPersistentState: () => pickPersistentState(deps.getState()) as AppState,
    validate: validateBackupData,
    applyRemoteState: backupRestoreCoordinator.applyImportedBackup,
    createSafetyBackup: () =>
      rotateAutomaticBackup(JSON.stringify(pickPersistentState(deps.getState()))),
    notify: deps.showToast,
    confirm: deps.showConfirm,
  });

  // ?demo=1 abre a apresentação da demo uma vez; sai da URL para não reabrir depois de recarregar.
  const urlParams = new URLSearchParams(location.search);
  const openDemoIntro = urlParams.get('demo') === '1';
  if (openDemoIntro) {
    urlParams.delete('demo');
    const query = urlParams.toString();
    history.replaceState(
      history.state,
      '',
      location.pathname + (query ? `?${query}` : '') + location.hash
    );
  }

  const demoController = createDemoController({
    openIntroOnMount: openDemoIntro,
    document: deps.document,
    storage: sessionStorage,
    demoKey: DEMO_STORAGE_KEY,
    flashKey: deps.modeFlashKey,
    isDemo: deps.isDemoMode,
    getState: deps.getState,
    enterMode: enterDemoMode,
    resetMode: resetDemoMode,
    exitMode: exitDemoMode,
    confirm: deps.showConfirm,
    reload: (tab?: string) => {
      suppressBeforeUnloadSave = true;
      stateSyncCoordinator.appStateStore.cancelPendingSave();
      if (tab === 'dashboard') {
        history.replaceState(history.state, '', location.pathname + location.search);
        window.scrollTo(0, 0);
      }
      location.reload();
    },
    activateTab: deps.activateTab,
    notify: deps.showToast,
  }).mount();

  return {
    sha256,
    rotateAutomaticBackup,
    createSafetyBackup: () =>
      rotateAutomaticBackup(JSON.stringify(pickPersistentState(deps.getState()))),
    validateBackupData,
    stateSyncCoordinator,
    backupRestoreCoordinator,
    demoController,
    errorCardImageStore,
    appStateStore: stateSyncCoordinator.appStateStore,
    scheduleSave: (options?: { silent?: boolean }) => {
      if (!deps.isDemoMode && !persistentStorageRequested) {
        persistentStorageRequested = true;
        void ensurePersistentStorage();
      }
      demoController.sync();
      stateSyncCoordinator.scheduleSave(options);
      cloudSaaSSync.onLocalSave(stateSyncCoordinator.appStateStore.getLastSerialized());
      deps.onStateChanged?.();
    },
    enqueueStateTransaction: stateSyncCoordinator.enqueueStateTransaction,
    loadState: stateSyncCoordinator.loadState,
    canSaveBeforeUnload: () =>
      !suppressBeforeUnloadSave &&
      !stateSyncCoordinator.isPersistenceBlocked() &&
      !stateSyncCoordinator.appStateStore.isTransactionActive(),
  };
}

import type { AppState } from '../../core/types.js';
import type { BackupValidationResult } from '../../storage/backup-validator.js';
import type { AutomaticBackupEntry } from '../../storage/backup-restore-controller.js';
/**
 * Controller de Interação do Usuário com Backup, Recuperação e Zona de Perigo.
 */
import { h } from 'preact';
import { buildExportReminder } from '../../domain/backup/export-reminder.js';
import { mountPreact } from '../preact-mount.js';
import { DataManagementModal } from '../modals/DataManagementModal.js';
import { syncDialogOpen } from '../primitives/dialog.js';

export interface BackupModalControllerContext {
  document: Document;
  window: Window & typeof globalThis;
  storage: {
    get: (key: string) => Promise<string | null>;
    remove: (key: string) => Promise<unknown>;
  };
  storageKeys: {
    storageKey: string;
    backupKey: string;
    backupIndexKey: string;
    automaticSlots: number;
  };
  sha256: (text: string) => Promise<string>;
  validate: (data: unknown) => BackupValidationResult;
  serialize: (state: AppState) => string;
  serializeAsync?: (state: AppState) => Promise<string>;
  fileName: (date: string, options?: { recovery?: boolean }) => string;
  summary: (data: AppState, version: number) => string;
  getState: () => AppState;
  getDate: () => string;
  notify: (message: string) => void;
  showConfirm: (
    message: string,
    onOk: () => void,
    onCancel?: () => void,
    options?: Record<string, unknown>
  ) => void;
  showPrompt: (
    message: string,
    config: {
      label: string;
      placeholder: string;
      confirmLabel: string;
      validate: (v: string) => string;
    },
    onOk: () => void | Promise<void>
  ) => void;
  isDemoMode: () => boolean;
  onApplyBackup: (normalizedState: AppState) => boolean | Promise<boolean>;
  onRestoreMediaFromRaw?: (parsedRaw: unknown) => Promise<void> | void;
  onResetComplete: () => void;
  /** Records that a backup file was downloaded (F7). */
  onExported?: () => void;
  maxBytes?: number;
}

export function confirmDestructiveReset(
  showConfirm: (
    message: string,
    onOk: () => void,
    onCancel?: () => void,
    options?: Record<string, unknown>
  ) => void,
  showPrompt: (
    message: string,
    config: {
      label: string;
      placeholder: string;
      confirmLabel: string;
      validate: (v: string) => string;
    },
    onOk: () => void | Promise<void>
  ) => void,
  onExecute: () => Promise<void>
): void {
  showConfirm(
    'Esta ação excluirá disciplinas, sessões, revisões, questões, simulados, metas, histórico e configurações. Exporte um backup antes de continuar.',
    () =>
      showPrompt(
        'Digite LIMPAR para confirmar a exclusão definitiva.',
        {
          label: 'Confirmação',
          placeholder: 'LIMPAR',
          confirmLabel: 'Limpar dados',
          validate: value => (value === 'LIMPAR' ? '' : 'Digite LIMPAR exatamente como exibido.'),
        },
        onExecute
      ),
    undefined,
    { title: 'Limpar todos os dados?', confirmLabel: 'Limpar dados…' }
  );
}

export async function exportAutomaticBackupHelper({
  storage,
  backupIndexKey,
  sha256,
  validate,
  download,
  notify,
  isDemoMode,
  todayISO,
}: {
  storage: { get: (key: string) => Promise<string | null> };
  backupIndexKey: string;
  sha256: (text: string) => Promise<string>;
  validate: (data: unknown) => { valid: boolean };
  download: (raw: string, name: string) => void;
  notify: (msg: string) => void;
  isDemoMode: () => boolean;
  todayISO: () => string;
}): Promise<boolean> {
  if (isDemoMode()) {
    notify('A recuperação real fica indisponível durante a demonstração.');
    return false;
  }
  try {
    const rawIndex = await storage.get(backupIndexKey);
    if (!rawIndex) {
      notify('Ainda não existe um snapshot automático de recuperação.');
      return false;
    }
    const index = JSON.parse(rawIndex);
    const snapshot = Array.isArray(index.snapshots)
      ? index.snapshots
          .slice()
          .sort((a: AutomaticBackupEntry, b: AutomaticBackupEntry) =>
            String(b.createdAt).localeCompare(String(a.createdAt))
          )[0]
      : null;
    if (!snapshot?.key) {
      notify('O índice de recuperação está vazio.');
      return false;
    }
    const raw = await storage.get(snapshot.key);
    const checksum = raw ? await sha256(raw) : null;
    if (!raw || (snapshot.checksum && checksum !== snapshot.checksum)) {
      notify('O snapshot automático falhou na verificação de integridade.');
      return false;
    }
    const validation = validate(JSON.parse(raw));
    if (!validation.valid) {
      notify('O snapshot automático não contém um estado restaurável.');
      return false;
    }
    const fileName = `recuperacao-extrato-estudos-${String(snapshot.createdAt || todayISO()).slice(
      0,
      10
    )}.json`;
    download(raw, fileName);
    notify('Snapshot verificado e exportado. Use “Importar backup” para restaurá-lo.');
    return true;
  } catch (error) {
    console.error('Falha ao exportar snapshot automático', error);
    notify('Não foi possível exportar o snapshot automático.');
    return false;
  }
}

export function createBackupModalController(ctx: BackupModalControllerContext) {
  const download = (raw: string, name: string) => {
    const blob = new ctx.window.Blob([raw], { type: 'application/json' });
    const url = ctx.window.URL.createObjectURL(blob);
    const anchor = ctx.document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    ctx.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    ctx.window.URL.revokeObjectURL(url);
  };

  // "Último backup exportado há N dias", in attention after a week (F7).
  const renderExportStatus = () => {
    const el = ctx.document.getElementById('backupExportStatus');
    if (!el) return;
    const reminder = buildExportReminder(ctx.getState()?.lastExportAt, ctx.getDate());
    el.textContent = reminder.text;
    el.classList.toggle('is-stale', reminder.stale);
  };

  const exportState = (state: AppState, date: string): boolean | Promise<boolean> => {
    if (ctx.isDemoMode()) {
      ctx.notify('Backups ficam indisponíveis durante a demonstração.');
      return false;
    }
    if (typeof ctx.serializeAsync === 'function') {
      return ctx.serializeAsync(state).then(raw => {
        download(raw, ctx.fileName(date));
        ctx.onExported?.();
        renderExportStatus();
        ctx.notify('Backup exportado.');
        return true;
      });
    }
    download(ctx.serialize(state), ctx.fileName(date));
    ctx.onExported?.();
    renderExportStatus();
    ctx.notify('Backup exportado.');
    return true;
  };

  const exportAutomatic = async (): Promise<boolean> => {
    return exportAutomaticBackupHelper({
      storage: ctx.storage,
      backupIndexKey: ctx.storageKeys.backupIndexKey,
      sha256: ctx.sha256,
      validate: ctx.validate,
      download,
      notify: ctx.notify,
      isDemoMode: ctx.isDemoMode,
      todayISO: ctx.getDate,
    });
  };

  const importFile = (file: File | null | undefined): void => {
    if (ctx.isDemoMode()) {
      ctx.notify('A importação fica indisponível durante a demonstração.');
      return;
    }
    if (!file) return;
    const maxBytes = ctx.maxBytes ?? 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      ctx.notify('O arquivo excede o limite de 10 MB para importação.');
      return;
    }
    const reader = new ctx.window.FileReader();
    reader.onload = () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch {
        ctx.notify('Arquivo inválido — não parece um backup deste extrato.');
        return;
      }
      const result = ctx.validate(parsed);
      if (result.valid === false) {
        ctx.notify(result.message || 'Arquivo de backup inválido.');
        return;
      }
      const summaryText = ctx.summary(result.normalized, result.version || 1);
      ctx.showConfirm(
        `${summaryText} Importar vai substituir todos os dados atuais.`,
        () => {
          const maybePromise = ctx.onRestoreMediaFromRaw?.(parsed);
          if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
            return (maybePromise as Promise<void>).then(() => {
              ctx.onApplyBackup(result.normalized);
            });
          }
          ctx.onApplyBackup(result.normalized);
        },
        undefined,
        { title: 'Substituir os dados pelo backup?', confirmLabel: 'Importar e substituir' }
      );
    };
    reader.onerror = () => ctx.notify('Não foi possível ler o arquivo selecionado.');
    reader.readAsText(file);
  };

  const clearAllData = async (): Promise<void> => {
    const { storageKey, backupKey, backupIndexKey, automaticSlots } = ctx.storageKeys;
    const keys = [
      storageKey,
      backupKey,
      backupIndexKey,
      ...Array.from({ length: automaticSlots }, (_, index) => `${backupKey}-${index}`),
    ];
    await Promise.all(keys.map(k => ctx.storage.remove(k)));
    ctx.onResetComplete();
  };

  const handleClearAllDataClick = (): void => {
    confirmDestructiveReset(ctx.showConfirm, ctx.showPrompt, clearAllData);
  };

  const listeners: Array<() => void> = [];
  const listen = (target: EventTarget | null, event: string, handler: (e: Event) => void) => {
    if (!target) return;
    target.addEventListener(event, handler);
    listeners.push(() => target.removeEventListener?.(event, handler));
  };

  const mountNode =
    typeof globalThis.document !== 'undefined' &&
    ctx.document === globalThis.document &&
    typeof ctx.document?.createElement === 'function'
      ? ctx.document.getElementById('dataManagementMount')
      : null;

  let isModalOpen = false;

  const renderDeclarativeModal = () => {
    if (!mountNode) return;
    mountPreact(
      h(DataManagementModal, {
        open: isModalOpen,
        onClose: () => setModalOpen(false),
      }),
      mountNode
    );
    syncDialogOpen(ctx.document, 'dataManagementOverlay', isModalOpen);
  };

  const setModalOpen = (nextOpen: boolean) => {
    isModalOpen = nextOpen;
    if (mountNode) {
      renderDeclarativeModal();
      if (isModalOpen) {
        renderExportStatus();
      }
      ctx.document
        .getElementById('openDataManagementBtn')
        ?.setAttribute('aria-expanded', String(isModalOpen));
      if (!isModalOpen) {
        const mainContent = ctx.document.getElementById('mainContent') as HTMLElement | null;
        if (mainContent && !ctx.document.querySelector?.('dialog[open], .modal-overlay.show')) {
          mainContent.inert = false;
        }
      }
      return;
    }

    const overlay =
      ctx.document.getElementById('dataManagementOverlay') ||
      ctx.document.getElementById('dataManagementDialog');
    const openBtn = ctx.document.getElementById('openDataManagementBtn');
    if (!overlay) return;
    if (isModalOpen) {
      renderExportStatus();
      overlay.classList.add('show');
      if (
        typeof (overlay as HTMLDialogElement).showModal === 'function' &&
        overlay.tagName === 'DIALOG'
      ) {
        try {
          (overlay as HTMLDialogElement).show();
        } catch {
          overlay.setAttribute('open', '');
        }
      }
      openBtn?.setAttribute('aria-expanded', 'true');
    } else {
      overlay.classList.remove('show');
      if (
        typeof (overlay as HTMLDialogElement).close === 'function' &&
        overlay.tagName === 'DIALOG'
      ) {
        try {
          (overlay as HTMLDialogElement).close();
        } catch {
          overlay.removeAttribute('open');
        }
      }
      openBtn?.setAttribute('aria-expanded', 'false');
    }
  };

  const mount = () => {
    if (mountNode) {
      renderDeclarativeModal();
    }

    const fileInput = ctx.document.getElementById('importBackupFile') as HTMLInputElement | null;
    const overlay =
      ctx.document.getElementById('dataManagementOverlay') ||
      ctx.document.getElementById('dataManagementDialog');
    const openBtn = ctx.document.getElementById('openDataManagementBtn');
    const closeBtn = ctx.document.getElementById('closeDataManagementBtn');

    renderExportStatus();
    const openModal = () => setModalOpen(true);
    const closeModal = () => setModalOpen(false);

    if (overlay && openBtn) {
      listen(openBtn, 'click', openModal);
      listen(ctx.document.getElementById('openDataManagementHeaderBtn'), 'click', openModal);
    }
    if (!mountNode) {
      if (overlay && closeBtn) {
        listen(closeBtn, 'click', closeModal);
      }
      if (overlay) {
        listen(overlay, 'click', e => {
          if (e.target === overlay) closeModal();
        });
      }
    }

    listen(ctx.document.getElementById('exportBackupBtn'), 'click', () =>
      exportState(ctx.getState(), ctx.getDate())
    );
    listen(ctx.document.getElementById('exportAutomaticBackupBtn'), 'click', () => {
      exportAutomatic();
    });
    listen(ctx.document.getElementById('importBackupBtn'), 'click', () => fileInput?.click());
    listen(fileInput, 'change', () => {
      if (!fileInput) return;
      if (fileInput.files?.[0]) importFile(fileInput.files[0]);
      fileInput.value = '';
    });
    listen(ctx.document.getElementById('clearAllDataBtn'), 'click', handleClearAllDataClick);
  };

  const unmount = () => {
    listeners.splice(0).forEach(remove => remove());
  };

  return {
    download,
    exportState,
    exportAutomatic,
    importFile,
    clearAllData,
    confirmDestructiveReset: handleClearAllDataClick,
    mount,
    unmount,
  };
}

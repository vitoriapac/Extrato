import type { AppState } from '../core/types.js';
import {
  summarizeAppState,
  type CloudSaaSProvider,
  type CloudVersionSummary,
} from '../storage/cloud-saas-provider.js';
import { cloudVersionSummaryText } from '../ui/components/CloudVersionsCard.js';

/** A ilha de conta (que tem o token do Clerk) publica o provedor aqui; null ao sair ou sem Pro. */
export const CLOUD_PROVIDER_EVENT = 'extrato:cloud-provider';
/** Botão "Sincronizar agora": baixa se a nuvem estiver à frente e envia o que estiver pendente. */
export const CLOUD_SYNC_NOW_EVENT = 'extrato:cloud-sync-now';
/** Restaurar uma versão diária da nuvem: detail { state, label, done(ok) }. */
export const CLOUD_RESTORE_VERSION_EVENT = 'extrato:cloud-restore-version';
/** Mídia de flashcards restaurada de backup local: dispara envio pendente se Pro estiver ativo. */
export const CLOUD_MEDIA_RESTORED_EVENT = 'extrato:media-restored';

function stateContentSignature(
  state: AppState | null | undefined,
  preSerialized?: string | null
): string | null {
  if (typeof preSerialized === 'string' && preSerialized.length > 0) {
    // Remove updatedAt e activeTimer para evitar pushes na nuvem por ticks/pausas do cronômetro.
    return preSerialized
      .replace(/,"updatedAt":"[^"]*"|"updatedAt":"[^"]*",?/, '')
      .replace(/,"activeTimer":(?:\{[^}]*\}|null)|"activeTimer":(?:\{[^}]*\}|null),?/, '');
  }
  if (!state || typeof state !== 'object') return null;
  try {
    return JSON.stringify({ ...state, updatedAt: undefined, activeTimer: undefined });
  } catch {
    return null;
  }
}

/** Resumo do estado deste aparelho para comparar com as versões: detail { summary } preenchido na hora. */
export const CLOUD_CURRENT_SUMMARY_EVENT = 'extrato:cloud-current-summary';
/** Estado persistente completo em memória (inclui coleções frias acima de 1,5 MB): detail { state }. */
export const CLOUD_CURRENT_STATE_EVENT = 'extrato:cloud-current-state';

/** Lê o resumo do estado local pela fiação da sincronização; null se ninguém respondeu. */
export function readCurrentCloudSummary(doc: Document): CloudVersionSummary | null {
  const detail: { summary: CloudVersionSummary | null } = { summary: null };
  doc.dispatchEvent(new CustomEvent(CLOUD_CURRENT_SUMMARY_EVENT, { detail }));
  return detail.summary;
}

/** Lê o estado persistente completo em memória pela fiação da sincronização; null se ninguém respondeu. */
export function readCurrentPersistentState(
  doc?: Pick<Document, 'dispatchEvent'> | null
): AppState | null {
  if (!doc || typeof doc.dispatchEvent !== 'function') return null;
  const detail: { state: AppState | null } = { state: null };
  doc.dispatchEvent(new CustomEvent(CLOUD_CURRENT_STATE_EVENT, { detail }));
  return detail.state;
}

export interface CloudRestoreVersionDetail {
  state: unknown;
  label: string;
  done?: (ok: boolean) => void;
}

export interface CloudSaaSSyncDeps {
  document: Document;
  isDisabled: () => boolean;
  getPersistentState: () => AppState;
  validate: (state: unknown) => { valid?: boolean; normalized?: AppState; message?: string } | null;
  applyRemoteState: (normalized: AppState) => boolean;
  createSafetyBackup: () => unknown;
  notify: (message: string) => void;
  /** Diálogo de confirmação do app; sem ele, envios que encolhem muito a nuvem ficam recusados. */
  confirm?: (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: { title?: string; confirmLabel?: string; cancelLabel?: string }
  ) => void;
}

// Outro diálogo aberto por cima fecha este sem chamar onCancel: o prazo evita um envio preso para sempre.
const REPLACE_CONFIRM_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Liga o Cloud Sync do plano Pro ao estado do app:
 * - ao receber o provedor (login Pro): baixa a versão da nuvem se for mais nova, senão envia a local;
 * - a cada salvamento local: envio com debounce;
 * - online/visibilidade: provider.bindWindowEvents (reenvio pendente e nova reconciliação).
 * Antes de aplicar dados da nuvem, guarda um backup automático do estado local.
 */
export function wireCloudSaaSSync(deps: CloudSaaSSyncDeps) {
  let provider: CloudSaaSProvider | null = null;
  let unbind: (() => void) | null = null;
  // Aplicar o estado remoto salva localmente; esse salvamento não deve voltar para a nuvem.
  let applyingRemote = false;
  let lastSyncedSignature: string | null = null;

  let deferSyncToast = false;
  let pendingDefaultSyncToast = false;

  const applyRemote = (remote: unknown) => {
    const validation = deps.validate(remote);
    if (!validation?.valid || !validation.normalized) {
      deps.notify(
        `Dados da nuvem rejeitados: ${validation?.message || 'estrutura inválida.'} Seus dados locais foram preservados.`
      );
      throw new Error('remote_state_invalid');
    }
    applyingRemote = true;
    try {
      if (deps.applyRemoteState(validation.normalized)) {
        lastSyncedSignature = stateContentSignature(deps.getPersistentState());
        if (deferSyncToast) {
          pendingDefaultSyncToast = true;
        } else {
          deps.notify('Dados sincronizados da nuvem.');
        }
      }
    } finally {
      applyingRemote = false;
    }
  };

  const handleLocalChangesArchived = () => {
    pendingDefaultSyncToast = false;
    deps.notify(
      'Dados sincronizados da nuvem. Alterações locais anteriores ficaram salvas no backup automático deste aparelho.'
    );
  };

  const reconcileOptions = () => ({
    localState: deps.getPersistentState(),
    onRemoteStateApplied: applyRemote,
    onBackupBeforeApply: () => {
      deps.createSafetyBackup();
    },
    onLocalChangesArchived: () => {
      handleLocalChangesArchived();
    },
  });

  async function syncNow(current: CloudSaaSProvider) {
    let pulled = false;
    deferSyncToast = true;
    pendingDefaultSyncToast = false;
    try {
      pulled = await current.reconcileWithRemote(reconcileOptions());
      if (pendingDefaultSyncToast) {
        pendingDefaultSyncToast = false;
        deps.notify('Dados sincronizados da nuvem.');
      }
    } catch (err) {
      pendingDefaultSyncToast = false;
      if (err instanceof Error && err.message === 'merge_conflict_deferred') {
        return; // usuário fechou o modal de conflito sem escolher: não envia por cima da nuvem
      }
      return; // estado remoto inválido ou indisponível: nada enviado por cima
    } finally {
      deferSyncToast = false;
    }
    if ((!pulled || current.hasPendingSync?.()) && provider === current) {
      const currentState = deps.getPersistentState();
      const res = await current.flushPendingSync(currentState);
      if (res?.success) {
        lastSyncedSignature = stateContentSignature(currentState);
      }
    }
  }

  deps.document.addEventListener(CLOUD_PROVIDER_EVENT, event => {
    unbind?.();
    unbind = null;
    provider?.cancelScheduledPush();
    const next =
      (event as CustomEvent<{ provider?: CloudSaaSProvider | null }>).detail?.provider ?? null;
    provider = next && !deps.isDisabled() ? next : null;
    if (!provider) return;
    const confirm = deps.confirm;
    provider.setReplaceConfirmer?.(
      confirm
        ? ({ remote, local }: { remote: CloudVersionSummary; local: CloudVersionSummary }) =>
            new Promise<boolean>(resolve => {
              let settled = false;
              const settle = (ok: boolean) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(ok);
              };
              const timer = setTimeout(() => settle(false), REPLACE_CONFIRM_TIMEOUT_MS);
              confirm(
                `Na nuvem: ${cloudVersionSummaryText(remote)}. Neste aparelho: ${cloudVersionSummaryText(local)}. Enviar troca a nuvem pelo que está aqui. Manter a nuvem traz os dados dela para este aparelho, e o que está aqui fica num backup automático.`,
                () => settle(true),
                () => {
                  settle(false);
                  // Depois que o envio recusado libera a fila; o provedor já esqueceu a base, então a nuvem desce.
                  setTimeout(() => {
                    if (provider) void syncNow(provider);
                  }, 0);
                },
                {
                  title: 'Trocar a nuvem por bem menos dados?',
                  confirmLabel: 'Enviar e substituir',
                  cancelLabel: 'Manter a nuvem',
                }
              );
            })
        : null
    );

    unbind = provider.bindWindowEvents({
      getCurrentState: deps.getPersistentState,
      onRemoteStateApplied: applyRemote,
      onBackupBeforeApply: () => {
        deps.createSafetyBackup();
      },
    });
    void syncNow(provider);
  });

  deps.document.addEventListener(CLOUD_CURRENT_SUMMARY_EVENT, event => {
    const detail = (event as CustomEvent<{ summary: CloudVersionSummary | null }>).detail;
    if (detail) detail.summary = summarizeAppState(deps.getPersistentState());
  });

  deps.document.addEventListener(CLOUD_CURRENT_STATE_EVENT, event => {
    const detail = (event as CustomEvent<{ state: AppState | null }>).detail;
    if (detail) detail.state = deps.getPersistentState();
  });

  // Restaurar: backup automático do que está no aparelho, aplica a versão e a envia como atual.
  deps.document.addEventListener(CLOUD_RESTORE_VERSION_EVENT, event => {
    const detail = (event as CustomEvent<CloudRestoreVersionDetail>).detail;
    if (!detail) return;
    const validation = deps.validate(detail.state);
    if (!validation?.valid || !validation.normalized) {
      deps.notify(
        `Versão da nuvem rejeitada: ${validation?.message || 'estrutura inválida.'} Seus dados locais foram preservados.`
      );
      detail.done?.(false);
      return;
    }
    deps.createSafetyBackup();
    applyingRemote = true;
    let applied = false;
    try {
      applied = deps.applyRemoteState(validation.normalized);
    } finally {
      applyingRemote = false;
    }
    if (applied) {
      const currentState = deps.getPersistentState();
      lastSyncedSignature = stateContentSignature(currentState);
      deps.notify(
        `Estudos restaurados para a cópia de ${detail.label}. O estado anterior ficou no backup automático deste aparelho.`
      );
      if (provider) void provider.flushPendingSync(currentState);
    }
    detail.done?.(applied);
  });

  deps.document.addEventListener(CLOUD_SYNC_NOW_EVENT, () => {
    if (provider) void syncNow(provider);
  });

  return {
    /** Chamado a cada salvamento local agendado. */
    onLocalSave(preSerialized?: string | null) {
      if (!provider || applyingRemote) return;
      const currentState = deps.getPersistentState();
      const sig = stateContentSignature(currentState, preSerialized);
      if (sig && sig === lastSyncedSignature && !provider.hasPendingSync?.()) {
        return;
      }
      lastSyncedSignature = sig;
      provider.schedulePush(currentState);
    },
  };
}

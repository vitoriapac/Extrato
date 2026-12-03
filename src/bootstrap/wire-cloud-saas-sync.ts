import type { CloudSaaSProvider } from '../storage/cloud-saas-provider.js';

/** A ilha de conta (que tem o token do Clerk) publica o provedor aqui; null ao sair ou sem Pro. */
export const CLOUD_PROVIDER_EVENT = 'extrato:cloud-provider';
/** Botão "Sincronizar agora": baixa se a nuvem estiver à frente e envia o que estiver pendente. */
export const CLOUD_SYNC_NOW_EVENT = 'extrato:cloud-sync-now';

export interface CloudSaaSSyncDeps {
  document: Document;
  isDisabled: () => boolean;
  getPersistentState: () => unknown;
  validate: (state: unknown) => { valid?: boolean; normalized?: unknown; message?: string } | null;
  applyRemoteState: (normalized: unknown) => boolean;
  createSafetyBackup: () => unknown;
  notify: (message: string) => void;
}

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
        deps.notify('Dados sincronizados da nuvem.');
      }
    } finally {
      applyingRemote = false;
    }
  };

  const reconcileOptions = () => ({
    localState: deps.getPersistentState(),
    onRemoteStateApplied: applyRemote,
    onBackupBeforeApply: () => {
      deps.createSafetyBackup();
    },
  });

  async function syncNow(current: CloudSaaSProvider) {
    let pulled = false;
    try {
      pulled = await current.reconcileWithRemote(reconcileOptions());
    } catch {
      return; // estado remoto inválido: já avisado, nada enviado por cima
    }
    if (!pulled && provider === current) {
      await current.flushPendingSync(deps.getPersistentState());
    }
  }

  deps.document.addEventListener(CLOUD_PROVIDER_EVENT, event => {
    unbind?.();
    unbind = null;
    provider?.cancelScheduledPush();
    const next = (event as CustomEvent<{ provider?: CloudSaaSProvider | null }>).detail?.provider ?? null;
    provider = next && !deps.isDisabled() ? next : null;
    if (!provider) return;

    unbind = provider.bindWindowEvents({
      getCurrentState: deps.getPersistentState,
      onRemoteStateApplied: applyRemote,
      onBackupBeforeApply: () => {
        deps.createSafetyBackup();
      },
    });
    void syncNow(provider);
  });

  deps.document.addEventListener(CLOUD_SYNC_NOW_EVENT, () => {
    if (provider) void syncNow(provider);
  });

  return {
    /** Chamado a cada salvamento local agendado. */
    onLocalSave() {
      if (provider && !applyingRemote) provider.schedulePush(deps.getPersistentState());
    },
  };
}

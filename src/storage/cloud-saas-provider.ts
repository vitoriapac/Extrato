/**
 * Provedor de Armazenamento e Sincronização em Nuvem SaaS (src/storage/cloud-saas-provider.ts)
 *
 * Conector modular para sincronização automática Local-Nuvem:
 * 1. Push com Debounce de 3s e Fila Offline (navigator.onLine + evento 'online').
 * 2. Pull e Reconciliação em visibilitychange e boot com backup rotativo pré-aplicação.
 * 3. Suporte opcional à criptografia ponta a ponta (Zero-Knowledge via Web Crypto AES-GCM-256).
 * 4. Observabilidade do estado de sincronização ('synced', 'syncing', 'pending', 'offline', 'error').
 */

import {
  base64ToBytes,
  bytesToBase64,
  decryptPayload,
  encryptPayload,
} from '../core/crypto-utils.js';
import { determineMergeDecision } from '../domain/auth/account-merge.js';
import type { AppState } from '../core/types.js';
import {
  computeAppendOnlyDelta,
  extractSyncBaseIds,
  mergeConflictingStates,
} from './state-conflict-merge.js';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error';

export interface SyncStatusEvent {
  status: SyncStatus;
  lastSyncedAt?: string | null;
  pendingCount?: number;
  error?: string | null;
}

export interface CloudSaaSConfig {
  apiUrl: string;
  authToken?: string;
  /** Token fresco a cada request (tokens do Clerk expiram em ~60 s); tem prioridade sobre authToken. */
  getAuthToken?: () => Promise<string | null>;
  deviceId?: string;
  timeoutMs?: number;
  debounceMs?: number;
  encryptionPassphrase?: string;
  storage?: Storage;
  isOnline?: () => boolean;
  /** Conta dona da sincronização: base e pendência ficam separadas por conta no mesmo navegador. */
  accountId?: string;
  /** Comprime payloads JSON grandes (>32 KB) com gzip no /push quando o navegador suportar. */
  compressPush?: boolean;
}

export interface CloudPushResult {
  success: boolean;
  serverUpdatedAt?: string;
  checksum?: string;
  conflict?: boolean;
  error?: string;
}

export interface CloudPullResult {
  success: boolean;
  state?: AppState | null;
  serverUpdatedAt?: string;
  checksum?: string;
  error?: string;
}

export interface CloudVersionResult {
  hasUpdate: boolean;
  serverUpdatedAt?: string;
  checksum?: string;
  error?: string;
}

export interface ReconcileOptions {
  localState: AppState;
  onRemoteStateApplied: (remoteState: AppState) => Promise<void> | void;
  onBackupBeforeApply?: (localState: AppState) => Promise<void> | void;
  onLocalChangesArchived?: () => void;
  migrateState?: (state: unknown) => AppState;
}

export interface CloudVersionSummary {
  subjects: number;
  topics: number;
  sessions: number;
  questions: number;
}

/**
 * Contagens do estado local, no mesmo formato do resumo das versões na nuvem.
 * shortcut: cópia de summarizeState em supabase/functions/_shared (a função não importa src/); mudar os dois juntos.
 */
export function summarizeAppState(state: unknown): CloudVersionSummary | null {
  if (!state || typeof state !== 'object' || (state as { encrypted?: unknown }).encrypted)
    return null;
  const data = state as Record<string, unknown>;
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]) : []);
  const subjects = list('subjects');
  const topics = subjects.reduce<number>((sum, subject) => {
    const items = (subject as { topics?: unknown })?.topics;
    return sum + (Array.isArray(items) ? items.length : 0);
  }, 0);
  const questions = list('questoes').reduce<number>((sum, item) => {
    const total = Number((item as { resolved?: unknown })?.resolved);
    return sum + (Number.isFinite(total) && total > 0 ? total : 0);
  }, 0);
  return { subjects: subjects.length, topics, sessions: list('studySessions').length, questions };
}

export interface CloudVersionItem {
  id: string;
  createdAt: string;
  /** null: versão cifrada ou servidor antigo, sem resumo. */
  summary?: CloudVersionSummary | null;
}

export type ReplaceConfirmer = (info: {
  remote: CloudVersionSummary;
  local: CloudVersionSummary;
}) => Promise<boolean>;

export type InitialMergeChoice = 'remote' | 'local' | 'cancel';

export type InitialMergeConfirmer = (info: {
  localUpdatedAt: string | null;
  remoteUpdatedAt: string | null;
  localSummary: CloudVersionSummary;
  remoteSummary: CloudVersionSummary | null;
}) => Promise<InitialMergeChoice>;

export interface FlushPendingSyncOptions {
  keepalive?: boolean;
}

export interface CloudMediaUploadResult {
  success: boolean;
  cloudPath?: string;
  error?: string;
}

export interface CloudSaaSProvider {
  pushState: (state: AppState) => Promise<CloudPushResult>;
  pullState: () => Promise<CloudPullResult>;
  checkRemoteVersion: (localUpdatedAt?: string | null) => Promise<CloudVersionResult>;
  healthCheck: () => Promise<boolean>;
  getConfig: () => CloudSaaSConfig;
  uploadMedia: (imageId: string, blob: Blob) => Promise<CloudMediaUploadResult>;
  downloadMedia: (imageId: string) => Promise<Blob | null>;
  deleteMedia: (imageId: string) => Promise<boolean>;
  pruneMedia?: (activeImageIds: readonly string[]) => Promise<number | null>;
  /** Versões diárias guardadas na nuvem (Pro), da mais nova para a mais antiga. */
  listVersions: () => Promise<CloudVersionItem[] | null>;
  /** Baixa uma versão para restaurar; null se falhar. */
  fetchVersion: (id: string) => Promise<unknown>;
  /** Quem pergunta ao aluno antes de trocar a nuvem por um estado bem menor; sem ele, o envio fica parado. */
  setReplaceConfirmer: (confirmer: ReplaceConfirmer | null) => void;
  /** Resolve conflito no 1º login desta conta quando há estudos locais e remotos divergentes. */
  setInitialMergeConfirmer?: (confirmer: InitialMergeConfirmer | null) => void;

  // Recursos Avançados da Fase 3
  schedulePush: (state: AppState, customDebounceMs?: number) => void;
  flushPendingSync: (
    currentState: AppState,
    options?: FlushPendingSyncOptions
  ) => Promise<CloudPushResult | null>;
  cancelScheduledPush: () => void;
  reconcileWithRemote: (options: ReconcileOptions) => Promise<boolean>;
  hasPendingSync: () => boolean;
  getSyncStatus: () => SyncStatus;
  getLastSyncedAt: () => string | null;
  getLastError: () => string | null;
  onSyncStatusChanged: (listener: (event: SyncStatusEvent) => void) => () => void;
  bindWindowEvents: (options: {
    getCurrentState: () => AppState;
    onRemoteStateApplied: (remoteState: AppState) => Promise<void> | void;
    onBackupBeforeApply?: (localState: AppState) => Promise<void> | void;
    migrateState?: (state: unknown) => AppState;
  }) => () => void;
}

export const PENDING_SYNC_KEY = 'extrato_pending_cloud_sync_v1';
export const LAST_SYNCED_KEY = 'extrato_last_cloud_synced_at_v1';
export const LAST_CHECKSUM_KEY = 'extrato_last_cloud_checksum_v1';
export const LAST_BASE_IDS_KEY = 'extrato_last_cloud_base_ids_v1';
export const DEVICE_ID_KEY = 'extrato_device_id_v1';

/** Gera ou recupera um identificador estável para este navegador/aparelho. */
export function getOrCreateDeviceId(
  storage: Storage | undefined = typeof globalThis !== 'undefined'
    ? globalThis.localStorage
    : undefined
): string | undefined {
  try {
    const existing = storage?.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-z0-9_-]{8,128}$/i.test(existing)) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    storage?.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return undefined;
  }
}

const errorText = (err: unknown, fallback: string) => {
  const { name, message } = (err ?? {}) as Partial<Error>;
  return name === 'AbortError' ? 'Tempo limite esgotado.' : message || fallback;
};

export function createCloudSaaSProvider({
  config,
  fetch = globalThis.fetch,
}: {
  config: CloudSaaSConfig;
  fetch?: typeof globalThis.fetch;
}): CloudSaaSProvider {
  const timeoutMs = config.timeoutMs || 8000;
  const defaultDebounceMs = config.debounceMs ?? 3000;
  const storage =
    config.storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined);

  const checkOnline =
    config.isOnline ??
    (() =>
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true);

  let currentStatus: SyncStatus = 'idle';
  // Por conta: a base de outra conta no mesmo navegador faria o envio passar por cima da nuvem errada.
  const lastSyncedKey = config.accountId
    ? `${LAST_SYNCED_KEY}:${config.accountId}`
    : LAST_SYNCED_KEY;
  const lastChecksumKey = config.accountId
    ? `${LAST_CHECKSUM_KEY}:${config.accountId}`
    : LAST_CHECKSUM_KEY;
  const pendingSyncKey = config.accountId
    ? `${PENDING_SYNC_KEY}:${config.accountId}`
    : PENDING_SYNC_KEY;
  const lastBaseIdsKey = config.accountId
    ? `${LAST_BASE_IDS_KEY}:${config.accountId}`
    : LAST_BASE_IDS_KEY;
  let lastSyncedAt: string | null = storage?.getItem(lastSyncedKey) || null;
  let lastSyncedChecksum: string | null = storage?.getItem(lastChecksumKey) || null;
  let lastError: string | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingStateSnapshot: AppState | null = null;
  let lastSyncedStateSnapshot: AppState | null = null;
  let lastSyncedSnapshotVersion: string | null = null;

  const listeners: Set<(event: SyncStatusEvent) => void> = new Set();
  let replaceConfirmer: ReplaceConfirmer | null = null;
  let initialMergeConfirmer: InitialMergeConfirmer | null = null;
  let boundWindowOptions: {
    getCurrentState: () => AppState;
    onRemoteStateApplied: (remoteState: AppState) => Promise<void> | void;
    onBackupBeforeApply?: (localState: AppState) => Promise<void> | void;
    migrateState?: (state: unknown) => AppState;
  } | null = null;

  function notifyStatus(status: SyncStatus, error: string | null = null) {
    currentStatus = status;
    lastError = error;
    const event: SyncStatusEvent = {
      status,
      lastSyncedAt,
      pendingCount: hasPendingSync() ? 1 : 0,
      error,
    };
    listeners.forEach(fn => {
      try {
        fn(event);
      } catch {
        // Ignora erros em listeners
      }
    });
  }

  function hasPendingSync(): boolean {
    try {
      return Boolean(storage?.getItem(pendingSyncKey) === 'true' || pendingStateSnapshot);
    } catch {
      return Boolean(pendingStateSnapshot);
    }
  }

  function markPendingSync(isPending: boolean) {
    try {
      if (isPending) {
        storage?.setItem(pendingSyncKey, 'true');
      } else {
        storage?.removeItem(pendingSyncKey);
      }
    } catch {
      // Ignora erro em localStorage
    }
  }

  function markLastSynced(dateIso: string, checksum?: string | null, syncedState?: unknown) {
    lastSyncedAt = dateIso;
    if (checksum) lastSyncedChecksum = checksum;
    try {
      storage?.setItem(lastSyncedKey, dateIso);
      if (checksum) storage?.setItem(lastChecksumKey, checksum);
      if (syncedState) {
        storage?.setItem(lastBaseIdsKey, JSON.stringify(extractSyncBaseIds(syncedState)));
      }
    } catch {
      // Ignora erro
    }
  }

  function readBaseIds(): Record<string, string[]> | undefined {
    try {
      const raw = storage?.getItem(lastBaseIdsKey);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, string[]>)
        : undefined;
    } catch {
      return undefined;
    }
  }

  // Outra aba do mesmo navegador pode ter sincronizado depois desta: vale a base mais nova gravada.
  function currentBaseVersion(): string | null {
    let stored: string | null = null;
    try {
      stored = storage?.getItem(lastSyncedKey) || null;
    } catch {
      stored = null;
    }
    if (!stored) return lastSyncedAt;
    if (!lastSyncedAt) return stored;
    return Date.parse(stored) > Date.parse(lastSyncedAt) ? stored : lastSyncedAt;
  }

  const KEEPALIVE_MAX_BYTES = 60_000;
  const textEncoder = new TextEncoder();

  function canUseKeepalive(body: BodyInit, requested?: boolean): boolean {
    if (!requested) return false;
    if (typeof body === 'string') return textEncoder.encode(body).byteLength <= KEEPALIVE_MAX_BYTES;
    if (body instanceof Uint8Array) return body.byteLength <= KEEPALIVE_MAX_BYTES;
    return false;
  }

  // Envios em fila: dois envios simultâneos mandariam a mesma base e o segundo voltaria 409.
  let pushChain: Promise<unknown> = Promise.resolve();
  function pushState(state: AppState, options?: FlushPendingSyncOptions): Promise<CloudPushResult> {
    const run = pushChain.then(() => pushStateNow(state, false, true, options));
    pushChain = run.catch(() => undefined);
    return run;
  }

  function buildEndpoint(
    path: 'push' | 'push-delta' | 'pull' | 'version' | 'versions' | 'health'
  ): string {
    const rawUrl = String(config.apiUrl || '').replace(/\/+$/, '');
    if (path === 'health') {
      return `${rawUrl}/health`;
    }
    // Se a URL já aponta diretamente para a Edge Function de state-sync
    if (rawUrl.endsWith('/state-sync') || rawUrl.includes('/functions/v1/state-sync')) {
      return `${rawUrl}/${path}`;
    }
    // Formato padrão da API SaaS REST
    return `${rawUrl}/v1/state/${path}`;
  }

  function buildMediaEndpoint(imageId: string): string {
    const rawUrl = String(config.apiUrl || '').replace(/\/+$/, '');
    const safeId = encodeURIComponent(imageId);
    if (rawUrl.endsWith('/state-sync') || rawUrl.includes('/functions/v1/state-sync')) {
      return `${rawUrl}/media/${safeId}`;
    }
    return `${rawUrl}/v1/state/media/${safeId}`;
  }

  async function buildAuthHeaders(contentType?: string): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    if (contentType) headers['Content-Type'] = contentType;
    const token = (config.getAuthToken ? await config.getAuthToken() : null) || config.authToken;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (config.deviceId) {
      headers['X-Device-Id'] = config.deviceId;
    }
    return headers;
  }

  async function buildHeaders(): Promise<Record<string, string>> {
    return buildAuthHeaders('application/json');
  }

  async function pushStateNow(
    state: AppState,
    confirmReplace = false,
    allowConflictRetry = true,
    options?: FlushPendingSyncOptions
  ): Promise<CloudPushResult> {
    if (!config.apiUrl) {
      notifyStatus('error', 'URL da API SaaS não configurada.');
      return { success: false, error: 'URL da API SaaS não configurada.' };
    }

    if (!checkOnline()) {
      pendingStateSnapshot = state;
      markPendingSync(true);
      notifyStatus('offline', 'Dispositivo desconectado da internet.');
      return { success: false, error: 'Sem conexão com a internet.' };
    }

    notifyStatus('syncing');

    try {
      const baseVersion = currentBaseVersion();
      // Só usa delta se o snapshot em memória corresponder exatamente à base compartilhada entre abas.
      if (
        !confirmReplace &&
        !config.encryptionPassphrase &&
        baseVersion &&
        lastSyncedStateSnapshot &&
        lastSyncedSnapshotVersion === baseVersion
      ) {
        const appendDelta = computeAppendOnlyDelta(lastSyncedStateSnapshot, state);
        if (appendDelta) {
          const deltaBody = JSON.stringify({
            schemaVersion: state.schemaVersion,
            append: appendDelta,
            clientUpdatedAt: state.updatedAt || new Date().toISOString(),
            baseServerUpdatedAt: baseVersion,
          });
          const deltaController = new AbortController();
          const deltaTimer = setTimeout(() => deltaController.abort(), timeoutMs);
          try {
            const deltaResponse = await fetch(buildEndpoint('push-delta'), {
              method: 'POST',
              headers: await buildHeaders(),
              body: deltaBody,
              ...(canUseKeepalive(deltaBody, options?.keepalive) ? { keepalive: true } : {}),
              signal: deltaController.signal,
            });
            clearTimeout(deltaTimer);
            if (deltaResponse.ok) {
              const deltaData = await deltaResponse.json();
              const confirmedServerTime = deltaData.serverUpdatedAt || new Date().toISOString();
              pendingStateSnapshot = null;
              lastSyncedStateSnapshot = state;
              lastSyncedSnapshotVersion = confirmedServerTime;
              markPendingSync(false);
              markLastSynced(confirmedServerTime, deltaData.checksum || null, state);
              notifyStatus('synced');
              return {
                success: true,
                serverUpdatedAt: confirmedServerTime,
                checksum: deltaData.checksum,
              };
            }
            if (deltaResponse.status === 409) {
              const deltaErr = await deltaResponse.json().catch(() => null);
              if (deltaErr?.code !== 'fallback_full') {
                if (allowConflictRetry && boundWindowOptions) {
                  try {
                    await reconcileWithRemote({
                      localState: boundWindowOptions.getCurrentState(),
                      onRemoteStateApplied: boundWindowOptions.onRemoteStateApplied,
                      onBackupBeforeApply: boundWindowOptions.onBackupBeforeApply,
                      migrateState: boundWindowOptions.migrateState,
                    });
                    if (hasPendingSync()) {
                      return pushStateNow(
                        boundWindowOptions.getCurrentState(),
                        false,
                        false,
                        options
                      );
                    }
                    return {
                      success: true,
                      serverUpdatedAt: lastSyncedAt || undefined,
                      checksum: lastSyncedChecksum || undefined,
                    };
                  } catch {
                    // Segue para erro padrão de 409
                  }
                }
                const errText =
                  'Outro aparelho sincronizou antes. Baixe a versão da nuvem antes de enviar.';
                markPendingSync(true);
                notifyStatus('error', errText);
                return { success: false, conflict: true, error: errText };
              }
            }
            // 404/405 ou fallback_full: segue para o push completo abaixo
          } catch {
            clearTimeout(deltaTimer);
            // Falha de rede ou abort no delta segue para tratamento/push padrão
          }
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let payloadJson: unknown = state;
      if (config.encryptionPassphrase) {
        const envelope = await encryptPayload(JSON.stringify(state), config.encryptionPassphrase);
        payloadJson = {
          schemaVersion: state.schemaVersion || 1,
          encrypted: true,
          envelope,
        };
      }

      const jsonBody = JSON.stringify({
        schemaVersion: state.schemaVersion,
        stateJson: payloadJson,
        clientUpdatedAt: state.updatedAt || new Date().toISOString(),
        baseServerUpdatedAt: currentBaseVersion() || undefined,
        ...(confirmReplace ? { confirmReplace: true } : {}),
      });
      const headers = await buildHeaders();
      let requestBody: BodyInit = jsonBody;
      if (
        config.compressPush &&
        jsonBody.length > 32_768 &&
        typeof CompressionStream === 'function'
      ) {
        try {
          const stream = new Blob([jsonBody]).stream().pipeThrough(new CompressionStream('gzip'));
          const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
          if (compressed.byteLength > 0 && compressed.byteLength < jsonBody.length) {
            requestBody = compressed;
            headers['Content-Encoding'] = 'gzip';
          }
        } catch {
          // Fallback silencioso para JSON puro se o stream falhar
        }
      }

      const response = await fetch(buildEndpoint('push'), {
        method: 'POST',
        headers,
        body: requestBody,
        ...(canUseKeepalive(requestBody, options?.keepalive) ? { keepalive: true } : {}),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.status === 409) {
        const body = await response.json().catch(() => null);
        if (body?.code === 'replace_requires_confirmation') {
          const remote = readVersionSummary(body.remote);
          const local = readVersionSummary(body.local);
          const confirmed =
            !confirmReplace && replaceConfirmer && remote && local
              ? await replaceConfirmer({ remote, local }).catch(() => false)
              : false;
          if (confirmed) return pushStateNow(state, true, allowConflictRetry, options);
          // Recusado: a nuvem fica como está, e sem base a próxima reconciliação a baixa (com backup do local).
          pendingStateSnapshot = null;
          lastSyncedStateSnapshot = null;
          lastSyncedSnapshotVersion = null;
          markPendingSync(false);
          lastSyncedAt = null;
          lastSyncedChecksum = null;
          try {
            storage?.removeItem(lastSyncedKey);
            storage?.removeItem(lastChecksumKey);
          } catch {
            // Ignora erro
          }
          const message =
            'Envio cancelado: a nuvem tem bem mais dados que este aparelho e foi mantida.';
          notifyStatus('error', message);
          return { success: false, error: message };
        }
      }

      if (!response.ok) {
        const isConflict = response.status === 409;
        if (isConflict && allowConflictRetry && boundWindowOptions) {
          try {
            await reconcileWithRemote({
              localState: boundWindowOptions.getCurrentState(),
              onRemoteStateApplied: boundWindowOptions.onRemoteStateApplied,
              onBackupBeforeApply: boundWindowOptions.onBackupBeforeApply,
              migrateState: boundWindowOptions.migrateState,
            });
            if (hasPendingSync()) {
              return pushStateNow(boundWindowOptions.getCurrentState(), false, false, options);
            }
            return {
              success: true,
              serverUpdatedAt: lastSyncedAt || undefined,
              checksum: lastSyncedChecksum || undefined,
            };
          } catch {
            // Segue para tratamento padrão de erro se a reconciliação automática falhar
          }
        }
        const errText = isConflict
          ? 'Outro aparelho sincronizou antes. Baixe a versão da nuvem antes de enviar.'
          : `Erro HTTP ${response.status}: ${response.statusText}`;
        markPendingSync(true);
        notifyStatus('error', errText);
        return { success: false, conflict: isConflict || undefined, error: errText };
      }

      const data = await response.json();
      const confirmedServerTime = data.serverUpdatedAt || new Date().toISOString();

      pendingStateSnapshot = null;
      lastSyncedStateSnapshot = state;
      lastSyncedSnapshotVersion = confirmedServerTime;
      markPendingSync(false);
      markLastSynced(confirmedServerTime, data.checksum || null, state);
      notifyStatus('synced');

      return {
        success: true,
        serverUpdatedAt: confirmedServerTime,
        checksum: data.checksum,
      };
    } catch (err) {
      const message = errorText(err, 'Falha de rede.');
      markPendingSync(true);
      notifyStatus(checkOnline() ? 'error' : 'offline', message);
      return { success: false, error: message };
    }
  }

  async function pullState(): Promise<CloudPullResult> {
    if (!config.apiUrl) {
      notifyStatus('error', 'URL da API SaaS não configurada.');
      return { success: false, error: 'URL da API SaaS não configurada.' };
    }

    notifyStatus('syncing');

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(buildEndpoint('pull'), {
        method: 'GET',
        headers: await buildHeaders(),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errText = `Erro HTTP ${response.status}: ${response.statusText}`;
        notifyStatus('error', errText);
        return { success: false, error: errText };
      }

      const data = await response.json();
      let stateData = data.stateJson || data.state || null;

      // Descriptografia E2EE se aplicável
      if (stateData && typeof stateData === 'object' && stateData.encrypted && stateData.envelope) {
        if (!config.encryptionPassphrase) {
          throw new Error('Estado remoto está criptografado, mas a senha E2EE não foi informada.');
        }
        const plainJson = await decryptPayload(stateData.envelope, config.encryptionPassphrase);
        stateData = JSON.parse(plainJson);
      }

      notifyStatus('synced');
      return {
        success: true,
        state: stateData,
        serverUpdatedAt: data.serverUpdatedAt,
        checksum: data.checksum,
      };
    } catch (err) {
      const message = errorText(err, 'Falha de rede.');
      notifyStatus('error', message);
      return { success: false, error: message };
    }
  }

  async function decryptIfNeeded(stateData: unknown): Promise<unknown> {
    const envelope = stateData as {
      encrypted?: unknown;
      envelope?: Parameters<typeof decryptPayload>[0];
    } | null;
    if (envelope && typeof envelope === 'object' && envelope.encrypted && envelope.envelope) {
      if (!config.encryptionPassphrase) {
        throw new Error('Estado remoto está criptografado, mas a senha E2EE não foi informada.');
      }
      return JSON.parse(await decryptPayload(envelope.envelope, config.encryptionPassphrase));
    }
    return stateData;
  }

  async function listVersions(): Promise<CloudVersionItem[] | null> {
    if (!config.apiUrl || !checkOnline()) return null;
    try {
      const response = await fetch(buildEndpoint('versions'), {
        method: 'GET',
        headers: await buildHeaders(),
      });
      if (!response.ok) return null;
      const data = await response.json();
      const versions: Array<{ id?: unknown; createdAt?: unknown; summary?: unknown } | null> =
        Array.isArray(data?.versions) ? data.versions : [];
      return versions.flatMap(item =>
        item && typeof item.id === 'string' && typeof item.createdAt === 'string'
          ? [{ id: item.id, createdAt: item.createdAt, summary: readVersionSummary(item.summary) }]
          : []
      );
    } catch {
      return null;
    }
  }

  function readVersionSummary(value: unknown): CloudVersionSummary | null {
    const raw = value as Partial<Record<keyof CloudVersionSummary, unknown>> | null;
    if (!raw || typeof raw !== 'object') return null;
    const count = (key: keyof CloudVersionSummary) => {
      const n = Number(raw[key]);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };
    return {
      subjects: count('subjects'),
      topics: count('topics'),
      sessions: count('sessions'),
      questions: count('questions'),
    };
  }

  async function fetchVersion(id: string): Promise<unknown> {
    if (!config.apiUrl || !id) return null;
    try {
      const response = await fetch(`${buildEndpoint('versions')}?id=${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: await buildHeaders(),
      });
      if (!response.ok) return null;
      const data = await response.json();
      return (await decryptIfNeeded(data?.stateJson ?? null)) ?? null;
    } catch {
      return null;
    }
  }

  async function checkRemoteVersion(localUpdatedAt?: string | null): Promise<CloudVersionResult> {
    if (!config.apiUrl) {
      return { hasUpdate: false, error: 'URL da API SaaS não configurada.' };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(buildEndpoint('version'), {
        method: 'GET',
        headers: await buildHeaders(),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        return { hasUpdate: false, error: `Erro HTTP ${response.status}` };
      }

      const data = await response.json();
      const serverTime = data.serverUpdatedAt ? Date.parse(data.serverUpdatedAt) : 0;
      const localTime = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;
      const sameChecksum = Boolean(
        data.checksum && lastSyncedChecksum && data.checksum === lastSyncedChecksum
      );

      return {
        hasUpdate: serverTime > localTime && !sameChecksum,
        serverUpdatedAt: data.serverUpdatedAt,
        checksum: data.checksum,
      };
    } catch (err) {
      return { hasUpdate: false, error: errorText(err, 'Falha de conexão.') };
    }
  }

  async function healthCheck(): Promise<boolean> {
    if (!config.apiUrl) return false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.min(3000, timeoutMs));
      const response = await fetch(buildEndpoint('health'), {
        method: 'GET',
        headers: await buildHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return response.ok;
    } catch {
      return false;
    }
  }

  function schedulePush(state: AppState, customDebounceMs?: number) {
    pendingStateSnapshot = state;
    markPendingSync(true);

    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }

    if (!checkOnline()) {
      notifyStatus('offline', 'Modo offline: envio agendado para quando a conexão voltar.');
      return;
    }

    notifyStatus('pending');
    const delay = customDebounceMs ?? defaultDebounceMs;
    debounceTimer = setTimeout(async () => {
      debounceTimer = null;
      if (pendingStateSnapshot) {
        await pushState(pendingStateSnapshot);
      }
    }, delay);
  }

  async function flushPendingSync(
    currentState: AppState,
    options?: FlushPendingSyncOptions
  ): Promise<CloudPushResult | null> {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    const stateToSend = currentState || pendingStateSnapshot;
    if (!stateToSend) return null;
    return await pushState(stateToSend, options);
  }

  function cancelScheduledPush() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  async function reconcileWithRemote(options: ReconcileOptions): Promise<boolean> {
    const {
      localState,
      onRemoteStateApplied,
      onBackupBeforeApply,
      onLocalChangesArchived,
      migrateState,
    } = options;
    // Compara a versão da nuvem com a última que este aparelho sincronizou, nunca com a hora da última
    // edição local: um aparelho vazio "editado" depois do último envio apagava a nuvem ao entrar.
    // Sem base (aparelho novo para esta conta) e com dados na nuvem, baixa (com backup do local antes).
    const baseBeforePull = currentBaseVersion();
    const versionCheck = await checkRemoteVersion(baseBeforePull);
    // Sem saber o que há na nuvem, quem chama não deve enviar o local por cima.
    if (versionCheck.error) {
      throw new Error('remote_version_unavailable');
    }
    if (!versionCheck.hasUpdate) {
      return false;
    }

    const pullResult = await pullState();
    if (!pullResult.success || !pullResult.state) {
      return false;
    }

    let nextState = pullResult.state;
    if (typeof migrateState === 'function') {
      try {
        nextState = migrateState(nextState);
      } catch (err) {
        notifyStatus('error', 'Falha ao migrar versão do estado recebido da nuvem.');
        return false;
      }
    }

    let explicitRemoteChoice = false;
    if (baseBeforePull === null && initialMergeConfirmer && localState) {
      const localSummary = summarizeAppState(localState);
      const remoteSummary = summarizeAppState(nextState);
      const hasLocalData = Boolean(
        localSummary &&
        (localSummary.subjects > 0 || localSummary.sessions > 0 || localSummary.questions > 0)
      );
      const hasRemoteData = Boolean(
        remoteSummary
          ? remoteSummary.subjects > 0 || remoteSummary.sessions > 0 || remoteSummary.questions > 0
          : nextState &&
              typeof nextState === 'object' &&
              (nextState as { encrypted?: unknown }).encrypted
      );
      const decision = determineMergeDecision({
        hasLocalData,
        localUpdatedAt: localState?.updatedAt ?? null,
        localChecksum: lastSyncedChecksum,
        hasRemoteData,
        remoteUpdatedAt: pullResult.serverUpdatedAt ?? null,
        remoteChecksum: pullResult.checksum ?? null,
      });
      if (decision.type === 'conflict' && localSummary) {
        const choice = await initialMergeConfirmer({
          localUpdatedAt: localState?.updatedAt ?? null,
          remoteUpdatedAt: pullResult.serverUpdatedAt ?? null,
          localSummary,
          remoteSummary,
        }).catch(() => 'cancel' as InitialMergeChoice);
        if (choice === 'cancel') {
          notifyStatus('idle');
          throw new Error('merge_conflict_deferred');
        }
        if (choice === 'local') {
          const baseTime = pullResult.serverUpdatedAt || new Date().toISOString();
          markLastSynced(baseTime, pullResult.checksum || null, localState);
          lastSyncedStateSnapshot = localState;
          lastSyncedSnapshotVersion = baseTime;
          await pushStateNow(localState, true, false);
          return true;
        }
        explicitRemoteChoice = true;
      }
    }

    // Salva backup de segurança do estado local antes de aplicar os dados da nuvem
    if (typeof onBackupBeforeApply === 'function' && localState) {
      try {
        await onBackupBeforeApply(localState);
      } catch {
        // Ignora erro de backup para não travar a aplicação
      }
    }

    const wasPendingBeforePull = hasPendingSync();
    let mergedPendingCount = 0;
    if (wasPendingBeforePull && !explicitRemoteChoice && localState) {
      const merged = mergeConflictingStates(localState, nextState, { baseIds: readBaseIds() });
      nextState = merged.mergedState;
      mergedPendingCount = merged.addedCount + merged.deletedCount;
    }

    if (typeof onRemoteStateApplied === 'function') {
      await onRemoteStateApplied(nextState);
    }

    if (pullResult.serverUpdatedAt) {
      lastSyncedStateSnapshot = nextState;
      lastSyncedSnapshotVersion = pullResult.serverUpdatedAt;
      markLastSynced(pullResult.serverUpdatedAt, pullResult.checksum || null, nextState);
    }
    if (mergedPendingCount > 0) {
      pendingStateSnapshot = nextState;
      markPendingSync(true);
      notifyStatus('pending');
      schedulePush(nextState);
    } else {
      pendingStateSnapshot = null;
      markPendingSync(false);
      notifyStatus('synced');
      if (wasPendingBeforePull) {
        onLocalChangesArchived?.();
      }
    }
    return true;
  }

  function bindWindowEvents(options: {
    getCurrentState: () => AppState;
    onRemoteStateApplied: (remoteState: AppState) => Promise<void> | void;
    onBackupBeforeApply?: (localState: AppState) => Promise<void> | void;
    migrateState?: (state: unknown) => AppState;
  }): () => void {
    boundWindowOptions = options;
    if (typeof window === 'undefined') {
      return () => {
        if (boundWindowOptions === options) boundWindowOptions = null;
      };
    }

    const handleOnline = () => {
      if (!hasPendingSync()) {
        notifyStatus('idle');
        return;
      }
      const state = options.getCurrentState();
      // Reconcilia antes de enviar pendências offline: evita conflito 409 cego se outro aparelho avançou.
      reconcileWithRemote({
        localState: state,
        onRemoteStateApplied: options.onRemoteStateApplied,
        onBackupBeforeApply: options.onBackupBeforeApply,
        migrateState: options.migrateState,
      })
        .then(pulled => {
          if (!pulled && hasPendingSync()) {
            return flushPendingSync(options.getCurrentState());
          }
          return null;
        })
        .catch(() => undefined);
    };

    const handleOffline = () => {
      notifyStatus('offline', 'Conexão perdida.');
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && checkOnline() && hasPendingSync()) {
        void flushPendingSync(options.getCurrentState(), { keepalive: true }).catch(
          () => undefined
        );
        return;
      }
      if (document.visibilityState === 'visible' && checkOnline()) {
        const state = options.getCurrentState();
        // Estado remoto recusado já avisa quem usa; sem catch vira "Uncaught (in promise)".
        reconcileWithRemote({
          localState: state,
          onRemoteStateApplied: options.onRemoteStateApplied,
          onBackupBeforeApply: options.onBackupBeforeApply,
          migrateState: options.migrateState,
        })
          .then(pulled => {
            if (!pulled && hasPendingSync()) {
              return flushPendingSync(options.getCurrentState());
            }
            return null;
          })
          .catch(() => undefined);
      }
    };

    const handlePageHide = () => {
      if (checkOnline() && hasPendingSync()) {
        void flushPendingSync(options.getCurrentState(), { keepalive: true }).catch(
          () => undefined
        );
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (boundWindowOptions === options) boundWindowOptions = null;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }

  async function uploadMedia(imageId: string, blob: Blob): Promise<CloudMediaUploadResult> {
    if (!config.apiUrl || !imageId || !blob) {
      return { success: false, error: 'Parâmetros inválidos.' };
    }
    if (!checkOnline()) {
      return { success: false, error: 'offline' };
    }
    try {
      let bodyBlob: Blob = blob;
      let mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/webp';
      if (config.encryptionPassphrase) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const envelope = await encryptPayload(
          JSON.stringify({ mime, data: bytesToBase64(bytes) }),
          config.encryptionPassphrase
        );
        bodyBlob = new Blob([JSON.stringify(envelope)], { type: 'application/octet-stream' });
        mime = 'application/octet-stream';
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(buildMediaEndpoint(imageId), {
        method: 'PUT',
        headers: await buildAuthHeaders(mime),
        body: bodyBlob,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) {
        return { success: false, error: `Erro HTTP ${response.status}` };
      }
      const data = await response.json().catch(() => ({}));
      return { success: true, cloudPath: data?.cloudPath || imageId };
    } catch (err) {
      return { success: false, error: errorText(err, 'Falha ao enviar imagem.') };
    }
  }

  async function downloadMedia(imageId: string): Promise<Blob | null> {
    if (!config.apiUrl || !imageId || !checkOnline()) {
      return null;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(buildMediaEndpoint(imageId), {
        method: 'GET',
        headers: await buildAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) return null;
      const blob = await response.blob();
      if (config.encryptionPassphrase) {
        const text = await blob.text();
        const plain = await decryptPayload(text, config.encryptionPassphrase);
        const parsed = JSON.parse(plain) as { mime?: string; data?: string };
        if (!parsed?.data) return null;
        return new Blob([base64ToBytes(parsed.data)], { type: parsed.mime || 'image/webp' });
      }
      return blob;
    } catch {
      return null;
    }
  }

  async function deleteMedia(imageId: string): Promise<boolean> {
    if (!config.apiUrl || !imageId || !checkOnline()) {
      return false;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(buildMediaEndpoint(imageId), {
        method: 'DELETE',
        headers: await buildAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return response.ok;
    } catch {
      return false;
    }
  }

  async function pruneMedia(activeImageIds: readonly string[]): Promise<number | null> {
    if (!config.apiUrl || !checkOnline()) return null;
    try {
      const rawUrl = String(config.apiUrl || '').replace(/\/+$/, '');
      const endpoint =
        rawUrl.endsWith('/state-sync') || rawUrl.includes('/functions/v1/state-sync')
          ? `${rawUrl}/media/prune`
          : `${rawUrl}/v1/state/media/prune`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: await buildHeaders(),
        body: JSON.stringify({ activeImageIds }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) return null;
      const data = await response.json().catch(() => null);
      return typeof data?.removedCount === 'number' ? data.removedCount : 0;
    } catch {
      return null;
    }
  }

  return Object.freeze({
    pushState,
    pullState,
    checkRemoteVersion,
    healthCheck,
    getConfig: () => ({ ...config }),
    uploadMedia,
    downloadMedia,
    deleteMedia,
    pruneMedia,
    listVersions,
    setReplaceConfirmer: (confirmer: ReplaceConfirmer | null) => {
      replaceConfirmer = confirmer;
    },
    setInitialMergeConfirmer: (confirmer: InitialMergeConfirmer | null) => {
      initialMergeConfirmer = confirmer;
    },
    fetchVersion,
    schedulePush,
    flushPendingSync,
    cancelScheduledPush,
    reconcileWithRemote,
    hasPendingSync,
    getSyncStatus: () => currentStatus,
    getLastSyncedAt: () => lastSyncedAt,
    getLastError: () => lastError,
    onSyncStatusChanged: (listener: (event: SyncStatusEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    bindWindowEvents,
  });
}

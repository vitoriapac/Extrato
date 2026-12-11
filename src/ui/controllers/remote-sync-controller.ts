/**
 * @fileoverview Controlador da interface de sincronização remota WebDAV com E2EE.
 *
 * Garantias de segurança:
 * - A chave de criptografia e a senha do WebDAV ficam apenas nos campos do formulário (memória da página);
 *   somente URL, usuário e o marcador da última sincronização são persistidos localmente.
 * - Antes de enviar, a versão do backup remoto é comparada com a última sincronização deste navegador;
 *   se a nuvem mudou, o envio só acontece após confirmação.
 * - O estado baixado passa pela mesma validação/migração da importação de backup e exige confirmação.
 * - Antes de substituir os dados locais, um snapshot verificado do estado atual precisa ser criado.
 */

import { h } from 'preact';
import { mountPreact } from '../preact-mount.js';
import { RemoteSyncModal, type RemoteSyncField } from '../components/RemoteSyncModal.js';
import { syncDialogOpen } from '../primitives/dialog.js';

export const REMOTE_SYNC_CONFIG_KEY = 'studytrack_remote_sync_config';

export const MIN_PASSPHRASE_LENGTH = 12;
export const PASSPHRASE_LOSS_WARNING =
  'Se você perder esta frase, o backup remoto não poderá ser recuperado: ninguém consegue decifrá-lo.';

/** Regra de frase mestre: mínimo de 12 caracteres (bloqueia o envio); força é só aviso (tamanho + variedade). */
export function evaluatePassphrase(passphrase: string): {
  ok: boolean;
  strength: 'invalida' | 'fraca' | 'media' | 'forte';
  message: string;
} {
  const value = String(passphrase || '');
  if (value.length < MIN_PASSPHRASE_LENGTH)
    return {
      ok: false,
      strength: 'invalida',
      message: `A frase precisa ter pelo menos ${MIN_PASSPHRASE_LENGTH} caracteres (faltam ${MIN_PASSPHRASE_LENGTH - value.length}).`,
    };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(re => re.test(value)).length;
  const unique = new Set(value).size;
  if (unique < 6 || (classes < 2 && value.length < 20))
    return {
      ok: true,
      strength: 'fraca',
      message: 'Frase fraca: misture letras, números e símbolos ou use uma frase longa.',
    };
  if (classes < 3 && value.length < 16)
    return {
      ok: true,
      strength: 'media',
      message: 'Frase razoável. Mais caracteres a deixam mais forte.',
    };
  return { ok: true, strength: 'forte', message: 'Frase forte.' };
}

/** Mesma normalização do provider, para que "pasta" e "pasta/" sejam o mesmo servidor. */
type Row = Record<string, unknown>;
export interface RemoteSyncMarker {
  serverUrl: string;
  envelopeAt: string;
}
const sameServer = (url: unknown) => {
  const clean = String(url || '').trim();
  return clean.endsWith('/') ? clean : `${clean}/`;
};

const validLastSync = (value: Partial<RemoteSyncMarker> | null | undefined) =>
  value && typeof value.serverUrl === 'string' && typeof value.envelopeAt === 'string'
    ? { serverUrl: value.serverUrl, envelopeAt: value.envelopeAt }
    : null;

/**
 * Lê as preferências persistidas, descartando qualquer senha gravada por versões anteriores.
 */
export function readRemoteSyncPreferences(storage: Storage | null | undefined): {
  serverUrl: string;
  username: string;
  lastSync?: RemoteSyncMarker;
} {
  const empty = { serverUrl: '', username: '' };
  if (!storage) return empty;
  let parsed;
  try {
    const raw = storage.getItem(REMOTE_SYNC_CONFIG_KEY);
    if (!raw) return empty;
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!parsed || typeof parsed !== 'object') return empty;
  const preferences: { serverUrl: string; username: string; lastSync?: RemoteSyncMarker } = {
    serverUrl: typeof parsed.serverUrl === 'string' ? parsed.serverUrl : '',
    username: typeof parsed.username === 'string' ? parsed.username : '',
  };
  const lastSync = validLastSync(parsed.lastSync);
  if (lastSync) preferences.lastSync = lastSync;
  if ('password' in parsed || 'passphrase' in parsed) {
    try {
      storage.setItem(REMOTE_SYNC_CONFIG_KEY, JSON.stringify(preferences));
    } catch {
      // Sem acesso ao armazenamento: a senha antiga não é usada de qualquer forma.
    }
  }
  return preferences;
}

/**
 * Persiste somente dados não secretos da conexão.
 */
export function writeRemoteSyncPreferences(
  storage: Storage | null | undefined,
  {
    serverUrl = '',
    username = '',
    lastSync = null,
  }: { serverUrl?: string; username?: string; lastSync?: RemoteSyncMarker | null } = {}
) {
  if (!storage) return false;
  const marker = validLastSync(lastSync);
  try {
    storage.setItem(
      REMOTE_SYNC_CONFIG_KEY,
      JSON.stringify(marker ? { serverUrl, username, lastSync: marker } : { serverUrl, username })
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * @param [options.onImported] retorna false quando não conseguiu aplicar o estado
 */
export function createRemoteSyncController({
  document = globalThis.document,
  window = globalThis.window,
  provider,
  getState = (): Row | null => null,
  validate,
  describe = () => 'Backup remoto válido.',
  confirm,
  createSnapshot,
  onImported = (_state: Row): boolean | void => {},
  notify = (_msg: string) => {},
  isDisabled = () => false,
}: any = {}) {
  if (
    typeof validate !== 'function' ||
    typeof confirm !== 'function' ||
    typeof createSnapshot !== 'function'
  ) {
    throw new TypeError(
      'Sincronização remota requer validação, confirmação e snapshot de segurança.'
    );
  }

  const mountNode =
    typeof globalThis.document !== 'undefined' &&
    document === globalThis.document &&
    typeof document?.createElement === 'function'
      ? document.getElementById('remoteSyncMount')
      : null;

  const openBtn = document?.getElementById('openRemoteSyncBtn');

  const overlay = mountNode ? null : document?.getElementById('remoteSyncOverlay');
  const closeBtn = mountNode ? null : document?.getElementById('closeRemoteSyncBtn');
  const saveBtn = mountNode ? null : document?.getElementById('saveRemoteSyncConfigBtn');
  const testBtn = mountNode ? null : document?.getElementById('testRemoteSyncBtn');
  const reconcileBtn = mountNode ? null : document?.getElementById('reconcileRemoteSyncBtn');
  const pushBtn = mountNode ? null : document?.getElementById('pushRemoteSyncBtn');
  const pullBtn = mountNode ? null : document?.getElementById('pullRemoteSyncBtn');

  const urlInput = mountNode
    ? null
    : (document?.getElementById('remoteSyncUrl') as HTMLInputElement | null);
  const userInput = mountNode
    ? null
    : (document?.getElementById('remoteSyncUsername') as HTMLInputElement | null);
  const passInput = mountNode
    ? null
    : (document?.getElementById('remoteSyncPassword') as HTMLInputElement | null);
  const phraseInput = mountNode
    ? null
    : (document?.getElementById('remoteSyncPassphrase') as HTMLInputElement | null);

  const statusBox = mountNode ? null : document?.getElementById('remoteSyncStatusBox');
  const statusMsg = mountNode ? null : document?.getElementById('remoteSyncStatusMsg');

  const formatPassphraseHint = (value: string) =>
    value
      ? `${evaluatePassphrase(value).message} ${PASSPHRASE_LOSS_WARNING}`
      : `Mínimo de ${MIN_PASSPHRASE_LENGTH} caracteres. ${PASSPHRASE_LOSS_WARNING}`;

  const passphraseHint = (() => {
    if (mountNode || !phraseInput || !document?.createElement || !phraseInput.parentNode)
      return null;
    const hint = document.createElement('small');
    hint.id = 'remoteSyncPassphraseHint';
    hint.setAttribute('aria-live', 'polite');
    hint.className = 'block mt-1 text-xs text-secondary';
    phraseInput.parentNode.insertBefore(hint, phraseInput.nextSibling);
    return hint;
  })();
  const updatePassphraseHint = () => {
    if (!passphraseHint) return;
    passphraseHint.textContent = formatPassphraseHint(phraseInput?.value || '');
  };

  const storage = (() => {
    try {
      return window?.localStorage;
    } catch {
      return null;
    }
  })();

  let previousFocus: HTMLElement | null = null;

  const viewState = {
    open: false,
    serverUrl: '',
    username: '',
    password: '',
    passphrase: '',
    statusText: '',
    statusError: false,
    statusVisible: false,
  };

  const renderModal = () => {
    if (!mountNode) return;
    mountPreact(
      h(RemoteSyncModal, {
        open: viewState.open,
        serverUrl: viewState.serverUrl,
        username: viewState.username,
        password: viewState.password,
        passphrase: viewState.passphrase,
        passphraseHint: formatPassphraseHint(viewState.passphrase),
        statusText: viewState.statusText,
        statusError: viewState.statusError,
        statusVisible: viewState.statusVisible,
        onFieldChange: (field: RemoteSyncField, value: string) => {
          viewState[field] = value;
          if (field === 'passphrase') renderModal();
        },
        onClose: () => close(),
        onSaveConfig: () => saveConfig(),
        onTestConnection: () => testConnection(),
        onReconcile: () => reconcile(),
        onPush: () => push(),
        onPull: () => pull(),
      }),
      mountNode
    );
    syncDialogOpen(document, 'remoteSyncOverlay', viewState.open);
  };

  const showStatus = (text: string, isError = false) => {
    if (mountNode) {
      viewState.statusVisible = true;
      viewState.statusError = isError;
      viewState.statusText = text;
      renderModal();
      return;
    }
    if (!statusBox || !statusMsg) return;
    statusBox.hidden = false;
    statusBox.style.color = isError ? 'var(--status-negative)' : 'var(--text-primary)';
    statusMsg.textContent = text;
  };

  const getConfig = () => {
    if (mountNode) {
      const liveUrl = (document?.getElementById('remoteSyncUrl') as HTMLInputElement | null)?.value;
      const liveUser = (document?.getElementById('remoteSyncUsername') as HTMLInputElement | null)
        ?.value;
      const livePass = (document?.getElementById('remoteSyncPassword') as HTMLInputElement | null)
        ?.value;
      const livePhrase = (
        document?.getElementById('remoteSyncPassphrase') as HTMLInputElement | null
      )?.value;
      return {
        serverUrl: (liveUrl ?? viewState.serverUrl).trim(),
        username: (liveUser ?? viewState.username).trim(),
        password: livePass ?? viewState.password,
        passphrase: livePhrase ?? viewState.passphrase,
      };
    }
    return {
      serverUrl: urlInput?.value?.trim() || '',
      username: userInput?.value?.trim() || '',
      password: passInput?.value || '',
      passphrase: phraseInput?.value || '',
    };
  };

  const loadSavedConfig = () => {
    const preferences = readRemoteSyncPreferences(storage);
    if (mountNode) {
      if (preferences.serverUrl) viewState.serverUrl = preferences.serverUrl;
      if (preferences.username) viewState.username = preferences.username;
      return;
    }
    if (urlInput && preferences.serverUrl) urlInput.value = preferences.serverUrl;
    if (userInput && preferences.username) userInput.value = preferences.username;
  };

  const saveConfig = () => {
    const { serverUrl, username } = getConfig();
    const { lastSync } = readRemoteSyncPreferences(storage);
    if (writeRemoteSyncPreferences(storage, { serverUrl, username, lastSync })) {
      notify('URL e usuário salvos neste navegador. Senha e chave não são armazenadas.');
    } else {
      notify('Não foi possível salvar as preferências.');
    }
  };

  const open = () => {
    if (isDisabled()) {
      notify('A sincronização remota fica indisponível durante o modo de demonstração.');
      return;
    }
    previousFocus = document?.activeElement;
    loadSavedConfig();
    if (mountNode) {
      viewState.statusVisible = false;
      viewState.open = true;
      renderModal();
      (document?.getElementById('remoteSyncPassphrase') as HTMLElement | null)?.focus();
      return;
    }
    if (statusBox) statusBox.hidden = true;
    overlay?.classList.add('show');
    phraseInput?.focus();
  };

  const close = ({ restoreFocus = true } = {}) => {
    if (mountNode) {
      if (!viewState.open) return;
      viewState.open = false;
      renderModal();
      if (!document?.querySelector?.('.modal-overlay.show,.onboarding-overlay.show,dialog[open]')) {
        document?.getElementById('mainContent')?.removeAttribute('inert');
      }
      if (restoreFocus && previousFocus && typeof previousFocus['focus'] === 'function') {
        previousFocus['focus']();
      }
      previousFocus = null;
      return;
    }
    overlay?.classList.remove('show');
    if (restoreFocus && previousFocus && typeof previousFocus['focus'] === 'function') {
      previousFocus['focus']();
    }
    previousFocus = null;
  };

  const lastSyncedEnvelopeAt = (serverUrl: string) => {
    const { lastSync } = readRemoteSyncPreferences(storage);
    return lastSync && sameServer(lastSync.serverUrl) === sameServer(serverUrl)
      ? lastSync.envelopeAt
      : null;
  };

  const recordSync = (serverUrl: string, envelopeAt: string) => {
    if (!envelopeAt) return;
    const preferences = readRemoteSyncPreferences(storage);
    writeRemoteSyncPreferences(storage, {
      ...preferences,
      lastSync: { serverUrl: sameServer(serverUrl), envelopeAt },
    });
  };

  const formatEnvelopeAt = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? iso
      : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  };

  /** A nuvem só mudou "por fora" se o envelope remoto não for o da última sincronização deste navegador. */
  const remoteChangedSinceLastSync = (version: Row | null | undefined, serverUrl: string) =>
    version!.exists && !(version!.valid && version!.createdAt === lastSyncedEnvelopeAt(serverUrl));

  const requireCredentials = (config: Row) => {
    if (!config.serverUrl || !config.passphrase) {
      showStatus('Informe a URL WebDAV e a Chave de Criptografia Mestre.', true);
      return false;
    }
    return true;
  };

  const testConnection = async () => {
    const config = getConfig();
    if (!config.serverUrl) {
      showStatus('Por favor, informe a URL da pasta WebDAV.', true);
      return;
    }
    showStatus('Testando conexão com o servidor WebDAV...');
    try {
      const result = await provider.testConnection(config);
      if (result.ok) showStatus('Conexão estabelecida com sucesso! Servidor acessível.');
      else showStatus(`Falha de conexão: ${result.message}`, true);
    } catch (error) {
      showStatus(`Erro ao conectar: ${(error as Error)?.message}`, true);
    }
  };

  const reconcile = async () => {
    const config = getConfig();
    if (!config.serverUrl) {
      showStatus('Por favor, informe a URL da pasta WebDAV.', true);
      return;
    }
    showStatus('Consultando estado remoto...');
    try {
      const version = await provider.checkRemoteVersion(config);
      if (!version.exists)
        showStatus('Nenhum backup na nuvem ainda. Envie o estado local para criar o primeiro.');
      else if (!version.valid) showStatus('O arquivo remoto não é um backup reconhecido.', true);
      else if (remoteChangedSinceLastSync(version, config.serverUrl))
        showStatus(
          `A nuvem tem um backup de ${formatEnvelopeAt(version.createdAt)} que este navegador ainda não baixou.`
        );
      else
        showStatus(
          'A nuvem está igual à última sincronização deste navegador. Envie se você fez mudanças aqui.'
        );
    } catch (error) {
      showStatus(`Falha ao verificar: ${(error as Error)?.message}`, true);
    }
  };

  const push = async () => {
    if (isDisabled()) {
      notify('Ação indisponível na demonstração.');
      return;
    }
    const config = getConfig();
    if (!requireCredentials(config)) return;
    const passphraseCheck = evaluatePassphrase(config.passphrase);
    if (!passphraseCheck.ok) {
      showStatus(passphraseCheck.message, true);
      return;
    }
    showStatus('Verificando o backup na nuvem...');
    let version;
    try {
      version = await provider.checkRemoteVersion(config);
    } catch (error) {
      showStatus(`Erro ao consultar a nuvem: ${(error as Error)?.message} Nada foi enviado.`, true);
      return;
    }
    if (!remoteChangedSinceLastSync(version, config.serverUrl)) {
      await upload(config);
      return;
    }
    const warning = version.valid
      ? `A nuvem tem um backup de ${formatEnvelopeAt(version.createdAt)} que este navegador ainda não baixou. Enviar vai substituí-lo. Continuar?`
      : 'O arquivo remoto não é um backup reconhecido. Enviar vai substituí-lo. Continuar?';
    close({ restoreFocus: false });
    confirm(warning, () => {
      upload(config);
    });
  };

  /** Pode rodar depois da confirmação, com o modal fechado: por isso também avisa por notify. */
  const upload = async (config: Row) => {
    showStatus('Criptografando com AES-GCM e enviando para a nuvem...');
    try {
      const result = await provider.uploadState(getState(), config);
      recordSync(String(config.serverUrl), result.envelopeAt);
      showStatus(`Upload concluído com sucesso (${result.sizeBytes} bytes criptografados).`);
      notify('Backup criptografado enviado para a nuvem.');
    } catch (error) {
      const message = `Erro no envio: ${(error as Error)?.message}`;
      showStatus(message, true);
      notify(message);
    }
  };

  /** Executado somente após a confirmação explícita do usuário. */
  const applyConfirmed = async (normalized: Row, syncMarker: Row | null = null) => {
    let snapshotCreated = false;
    try {
      snapshotCreated = await createSnapshot();
    } catch {
      snapshotCreated = false;
    }
    if (!snapshotCreated) {
      notify('Não foi possível criar o snapshot de segurança dos dados atuais. Nada foi alterado.');
      return false;
    }
    if (onImported(normalized) === false) return false;
    if (syncMarker) recordSync(String(syncMarker.serverUrl), String(syncMarker.envelopeAt));
    return true;
  };

  const pull = async ({ allowOlder = false } = {}) => {
    if (isDisabled()) {
      notify('Ação indisponível na demonstração.');
      return;
    }
    const config = getConfig();
    if (!requireCredentials(config)) return;
    showStatus('Baixando e decriptografando dados remotos...');
    let result;
    try {
      result = await provider.downloadState({
        ...config,
        lastEnvelopeAt: lastSyncedEnvelopeAt(config.serverUrl),
        allowOlder,
      });
    } catch (error) {
      showStatus(`Erro na decriptografia/download: ${(error as Error)?.message}`, true);
      return;
    }
    if (result?.rollback) {
      close({ restoreFocus: false });
      confirm(
        `${result.message} (backup de ${formatEnvelopeAt(result.envelopeAt)}). Isso pode ser um arquivo antigo reenviado ao servidor. Baixar mesmo assim?`,
        () => {
          pull({ allowOlder: true });
        }
      );
      return;
    }
    if (!result?.ok || !result.state) {
      showStatus(result?.message || 'Nenhum dado encontrado.', true);
      return;
    }

    let validation;
    try {
      validation = validate(result.state);
    } catch {
      validation = { valid: false, message: 'O backup remoto não pôde ser validado.' };
    }
    if (!validation?.valid || !validation.normalized) {
      showStatus(
        `Backup remoto rejeitado: ${validation?.message || 'estrutura inválida.'} Seus dados locais foram preservados.`,
        true
      );
      return;
    }

    close({ restoreFocus: false });
    confirm(
      `${describe(validation)} Baixar da nuvem vai substituir todos os dados atuais. Um snapshot de segurança do estado atual será criado antes. Continuar?`,
      () => {
        applyConfirmed(validation.normalized, {
          serverUrl: config.serverUrl,
          envelopeAt: result.envelopeAt,
        });
      }
    );
  };

  const mount = () => {
    openBtn?.addEventListener('click', open);
    if (mountNode) {
      renderModal();
      return api;
    }
    closeBtn?.addEventListener('click', () => close());
    saveBtn?.addEventListener('click', saveConfig);
    testBtn?.addEventListener('click', testConnection);
    reconcileBtn?.addEventListener('click', reconcile);
    pushBtn?.addEventListener('click', push);
    pullBtn?.addEventListener('click', () => pull());
    phraseInput?.addEventListener('input', updatePassphraseHint);
    updatePassphraseHint();

    overlay?.addEventListener('keydown', (event: KeyboardEvent) => {
      if ((event as KeyboardEvent).key === 'Escape') {
        event.preventDefault();
        close();
      }
    });

    return api;
  };

  const api = Object.freeze({
    open,
    close,
    mount,
    testConnection,
    reconcile,
    push,
    pull,
    applyConfirmed,
  });
  return api;
}

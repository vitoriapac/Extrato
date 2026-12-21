import { createIndexedDbProvider, type IndexedDbProviderConfig } from './indexed-db-provider.ts';
import { createLocalStorageProvider } from './local-storage-provider.ts';

const localProvider = createLocalStorageProvider();

export function repositoryReadLocalState(key: string): string | null {
  return localProvider.get(key);
}

export function repositoryWriteLocalState(value: string, key: string): boolean {
  return localProvider.set(key, value);
}

function serializedTimestamp(value: string): number {
  try {
    return Date.parse(JSON.parse(value)?.updatedAt || 0) || 0;
  } catch {
    return 0;
  }
}

export interface StorageManager {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<boolean>;
  setDurable: (key: string, value: string) => Promise<boolean>;
  remove: (key: string) => Promise<boolean>;
}

/** Armazenamento injetado pelo hospedeiro (window.storage), quando existe. */
export interface HostStorage {
  get?: (key: string, shared: boolean) => Promise<{ value?: string } | null | undefined>;
  set?: (key: string, value: string, shared: boolean) => Promise<unknown>;
  delete?: (key: string, shared: boolean) => Promise<unknown>;
}

export interface StorageManagerProviders {
  indexedDb?: {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<unknown>;
    remove: (key: string) => Promise<unknown>;
  };
  local?: {
    get: (key: string) => string | null;
    set: (key: string, value: string) => boolean;
    remove: (key: string) => boolean;
  };
  windowStorage?: HostStorage;
}

// Providers are injectable so the "newest copy wins" rule can be tested without a browser.
export function createStorageManager(
  config?: IndexedDbProviderConfig,
  {
    indexedDb = createIndexedDbProvider(config),
    local = localProvider,
    windowStorage = (globalThis as { storage?: HostStorage }).storage,
  }: StorageManagerProviders = {}
): StorageManager {
  const LOCAL_FALLBACK_MAX_CHARS = 1_500_000;

  return {
    async get(key: string): Promise<string | null> {
      const [idbValue, hostValue] = await Promise.all([
        indexedDb.get(key).catch(error => {
          console.warn('IndexedDB indisponível', error);
          return null;
        }),
        windowStorage && typeof windowStorage.get === 'function'
          ? windowStorage.get(key, false).catch(error => {
              console.warn('window.storage indisponível', error);
              return null;
            })
          : Promise.resolve(null),
      ]);
      const values: string[] = [];
      if (typeof idbValue === 'string' && idbValue) values.push(idbValue);
      if (hostValue?.value) values.push(hostValue.value);
      const localValue = local.get(key);
      if (localValue) values.push(localValue);
      return values.sort((a, b) => serializedTimestamp(b) - serializedTimestamp(a))[0] || null;
    },
    async set(key: string, value: string): Promise<boolean> {
      const [idbOk, hostOk] = await Promise.all([
        indexedDb
          .set(key, value)
          .then(() => true)
          .catch(error => {
            console.warn('Falha no IndexedDB', error);
            return false;
          }),
        windowStorage && typeof windowStorage.set === 'function'
          ? windowStorage
              .set(key, value, false)
              .then(() => true)
              .catch(error => {
                console.warn('Falha no window.storage', error);
                return false;
              })
          : Promise.resolve(false),
      ]);
      let success = idbOk || hostOk;
      // Evita reescrita redundante no localStorage quando o IndexedDB já gravou a mesma cópia
      // ou quando o payload ultrapassa o limite seguro de ~1.5M chars (proteção contra quota).
      const skipLocal =
        success && (value.length > LOCAL_FALLBACK_MAX_CHARS || local.get(key) === value);
      if (!skipLocal && local.set(key, value)) {
        success = true;
      }
      return success;
    },
    // Large copies (automatic backups) skip localStorage: its ~5M-character quota would fill and
    // then silently stop updating the main state. A stale local copy of the key is dropped.
    async setDurable(key: string, value: string): Promise<boolean> {
      const [idbOk, hostOk] = await Promise.all([
        indexedDb
          .set(key, value)
          .then(() => true)
          .catch(error => {
            console.warn('Falha no IndexedDB', error);
            return false;
          }),
        windowStorage && typeof windowStorage.set === 'function'
          ? windowStorage
              .set(key, value, false)
              .then(() => true)
              .catch(error => {
                console.warn('Falha no window.storage', error);
                return false;
              })
          : Promise.resolve(false),
      ]);
      const success = idbOk || hostOk;
      if (success) local.remove(key);
      return success;
    },
    async remove(key: string): Promise<boolean> {
      const [idbOk, hostOk] = await Promise.all([
        indexedDb
          .remove(key)
          .then(() => true)
          .catch(error => {
            console.warn('Falha ao remover do IndexedDB', error);
            return false;
          }),
        windowStorage && typeof windowStorage.delete === 'function'
          ? windowStorage
              .delete(key, false)
              .then(() => true)
              .catch(error => {
                console.warn('Falha ao remover do window.storage', error);
                return false;
              })
          : Promise.resolve(false),
      ]);
      let success = idbOk || hostOk;
      if (local.remove(key)) success = true;
      return success;
    },
  };
}

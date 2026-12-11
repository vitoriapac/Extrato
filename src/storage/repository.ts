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
  return {
    async get(key: string): Promise<string | null> {
      const values: string[] = [];
      try {
        const value = await indexedDb.get(key);
        if (typeof value === 'string' && value) values.push(value);
      } catch (error) {
        console.warn('IndexedDB indisponível', error);
      }
      if (windowStorage && typeof windowStorage.get === 'function') {
        try {
          const result = await windowStorage.get(key, false);
          if (result?.value) values.push(result.value);
        } catch (error) {
          console.warn('window.storage indisponível', error);
        }
      }
      const localValue = local.get(key);
      if (localValue) values.push(localValue);
      return values.sort((a, b) => serializedTimestamp(b) - serializedTimestamp(a))[0] || null;
    },
    async set(key: string, value: string): Promise<boolean> {
      let success = false;
      try {
        await indexedDb.set(key, value);
        success = true;
      } catch (error) {
        console.warn('Falha no IndexedDB', error);
      }
      if (windowStorage && typeof windowStorage.set === 'function') {
        try {
          await windowStorage.set(key, value, false);
          success = true;
        } catch (error) {
          console.warn('Falha no window.storage', error);
        }
      }
      if (local.set(key, value)) success = true;
      return success;
    },
    // Large copies (automatic backups) skip localStorage: its ~5M-character quota would fill and
    // then silently stop updating the main state. A stale local copy of the key is dropped.
    async setDurable(key: string, value: string): Promise<boolean> {
      let success = false;
      try {
        await indexedDb.set(key, value);
        success = true;
      } catch (error) {
        console.warn('Falha no IndexedDB', error);
      }
      if (windowStorage && typeof windowStorage.set === 'function') {
        try {
          await windowStorage.set(key, value, false);
          success = true;
        } catch (error) {
          console.warn('Falha no window.storage', error);
        }
      }
      if (success) local.remove(key);
      return success;
    },
    async remove(key: string): Promise<boolean> {
      let success = false;
      try {
        await indexedDb.remove(key);
        success = true;
      } catch (error) {
        console.warn('Falha ao remover do IndexedDB', error);
      }
      if (windowStorage && typeof windowStorage.delete === 'function') {
        try {
          await windowStorage.delete(key, false);
          success = true;
        } catch (error) {
          console.warn('Falha ao remover do window.storage', error);
        }
      }
      if (local.remove(key)) success = true;
      return success;
    },
  };
}

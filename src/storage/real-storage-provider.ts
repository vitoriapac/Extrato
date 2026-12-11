import { assertStorageProvider, type StorageProvider } from './storage-provider.ts';

export interface RealStorageProviderOptions {
  manager?: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<boolean>;
    setDurable?: (key: string, value: string) => Promise<boolean>;
    remove: (key: string) => Promise<boolean>;
  };
  readLocal?: (key: string) => string | null;
  writeLocal?: (value: string, key: string) => boolean;
  removeLocal?: (key: string) => void;
}

export function createRealStorageProvider({
  manager,
  readLocal,
  writeLocal,
  removeLocal,
}: RealStorageProviderOptions = {}): StorageProvider {
  if (
    !manager ||
    (['get', 'set', 'remove'] as const).some(method => typeof manager[method] !== 'function')
  )
    throw new TypeError('O provider real requer um gerenciador persistente.');
  if (typeof readLocal !== 'function' || typeof writeLocal !== 'function')
    throw new TypeError('O provider real requer acesso ao armazenamento local.');
  return assertStorageProvider({
    get: (key: string) => manager.get(key),
    set: (key: string, value: string) => manager.set(key, value),
    setDurable: (key: string, value: string) =>
      manager.setDurable ? manager.setDurable(key, value) : manager.set(key, value),
    remove: async (key: string) => {
      const removed = await manager.remove(key);
      if (typeof removeLocal === 'function') removeLocal(key);
      return removed;
    },
    readLocal: (key: string) => readLocal(key),
    writeLocal: (key: string, value: string) => writeLocal(value, key),
    mode: 'real',
  });
}

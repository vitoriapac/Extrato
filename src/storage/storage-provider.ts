export const STORAGE_PROVIDER_METHODS = Object.freeze([
  'get',
  'set',
  'remove',
  'readLocal',
  'writeLocal',
] as const);

export interface StorageProvider {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<boolean>;
  setDurable?: (key: string, value: string) => Promise<boolean>;
  remove: (key: string) => Promise<boolean>;
  readLocal: (key: string) => string | null;
  writeLocal: (key: string, value: string) => boolean;
  load?: (key: string) => Promise<string | null>;
  save?: (key: string, value: string) => Promise<boolean>;
  exportBackup?: (key: string) => Promise<string | null>;
  importBackup?: (key: string, value: string) => Promise<boolean>;
  mode?: 'real' | 'demo' | string;
}

/**
 * Valida se um objeto cumpre o contrato mínimo de provedor de armazenamento.
 */
export function assertStorageProvider(provider: StorageProvider): StorageProvider {
  if (!provider || STORAGE_PROVIDER_METHODS.some(method => typeof provider[method] !== 'function'))
    throw new TypeError('Provider de armazenamento incompleto.');
  provider.load = provider.load || provider.get.bind(provider);
  provider.save = provider.save || provider.set.bind(provider);
  provider.exportBackup = provider.exportBackup || provider.get.bind(provider);
  provider.importBackup = provider.importBackup || provider.set.bind(provider);
  return provider;
}

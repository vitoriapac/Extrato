export interface IndexedDbProviderConfig {
  dbName?: string;
  dbVersion?: number;
  storeName?: string;
  indexedDB?: IDBFactory;
}

export interface IndexedDbProvider {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown) => Promise<boolean>;
  remove: (key: string) => Promise<boolean>;
}

export function createIndexedDbProvider({
  dbName = '',
  dbVersion = 1,
  storeName = '',
  indexedDB = globalThis.indexedDB,
}: IndexedDbProviderConfig = {}): IndexedDbProvider {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (!indexedDB) {
        reject(new Error('IndexedDB indisponível'));
        return;
      }
      const request = indexedDB.open(dbName, dbVersion);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(storeName))
          request.result.createObjectStore(storeName);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          dbPromise = null;
        };
        db.onversionchange = () => {
          dbPromise = null;
          db.close();
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
    return dbPromise;
  };

  const transaction = async <T = unknown>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest
  ): Promise<T> => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode),
        request = operation(tx.objectStore(storeName));
      request.onsuccess = () => {
        if (mode === 'readonly') resolve(request.result || null);
      };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => {
        if (mode !== 'readonly') resolve(true as T);
      };
      tx.onabort = () => reject(tx.error || new Error('Transação IndexedDB abortada'));
      tx.onerror = () => reject(tx.error);
    });
  };
  return {
    get: (key: string) => transaction('readonly', store => store.get(key)),
    set: (key: string, value: unknown) =>
      transaction<boolean>('readwrite', store => store.put(value, key)),
    remove: (key: string) => transaction<boolean>('readwrite', store => store.delete(key)),
  };
}

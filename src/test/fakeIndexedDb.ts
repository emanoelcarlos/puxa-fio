// Minimal faithful in-memory IndexedDB shim for Vitest / jsdom environments.

interface FakeStoreData {
  keyPath: string;
  records: Map<IDBValidKey, unknown>;
}

interface FakeDatabaseData {
  version: number;
  stores: Map<string, FakeStoreData>;
}

const databases = new Map<string, FakeDatabaseData>();

function createRequest<T>(): IDBRequest<T> {
  return {
    result: undefined as unknown as T,
    error: null,
    onsuccess: null,
    onerror: null,
    readyState: 'pending',
  } as unknown as IDBRequest<T>;
}

function createFakeTransaction(
  dbData: FakeDatabaseData,
  storeNames: string | string[],
  mode: IDBTransactionMode
): IDBTransaction {
  const names = Array.isArray(storeNames) ? storeNames : [storeNames];
  let pendingRequests = 0;
  let completionScheduled = false;
  let finished = false;

  const tx = {
    mode,
    error: null as DOMException | null,
    oncomplete: null as ((ev: Event) => void) | null,
    onerror: null as ((ev: Event) => void) | null,
    onabort: null as ((ev: Event) => void) | null,
    objectStore(name: string): IDBObjectStore {
      if (!names.includes(name)) {
        throw new Error(`Object store "${name}" not in transaction scope`);
      }
      const storeData = dbData.stores.get(name);
      if (!storeData) {
        throw new Error(`Object store "${name}" does not exist`);
      }

      const scheduleRequest = <T>(work: () => T): IDBRequest<T> => {
        const req = createRequest<T>();
        pendingRequests++;
        queueMicrotask(() => {
          try {
            const value = work();
            (req as { result: T }).result = value;
            (req as { readyState: string }).readyState = 'done';
            req.onsuccess?.({ target: req } as unknown as Event);
          } catch (err) {
            const domErr = err instanceof Error ? (err as unknown as DOMException) : null;
            (req as { error: DOMException | null }).error = domErr;
            (req as { readyState: string }).readyState = 'done';
            (tx as { error: DOMException | null }).error = domErr;
            req.onerror?.({ target: req } as unknown as Event);
            if (!finished) {
              finished = true;
              tx.onerror?.({ target: tx } as unknown as Event);
            }
          } finally {
            pendingRequests--;
            maybeComplete();
          }
        });
        return req;
      };

      return {
        get(key: IDBValidKey) {
          return scheduleRequest(() => {
            const val = storeData.records.get(key);
            return val === undefined ? undefined : structuredClone(val);
          });
        },
        getAll() {
          return scheduleRequest(() =>
            Array.from(storeData.records.values()).map((v) => structuredClone(v))
          );
        },
        getAllKeys() {
          return scheduleRequest(() => Array.from(storeData.records.keys()));
        },
        put(value: Record<string, unknown>) {
          return scheduleRequest(() => {
            const key = value[storeData.keyPath] as IDBValidKey;
            storeData.records.set(key, structuredClone(value));
            return key;
          });
        },
        delete(key: IDBValidKey) {
          return scheduleRequest(() => {
            storeData.records.delete(key);
            return undefined;
          });
        },
        clear() {
          return scheduleRequest(() => {
            storeData.records.clear();
            return undefined;
          });
        },
      } as unknown as IDBObjectStore;
    },
  } as unknown as IDBTransaction;

  const maybeComplete = () => {
    if (finished || completionScheduled || pendingRequests > 0) return;
    completionScheduled = true;
    queueMicrotask(() => {
      completionScheduled = false;
      if (finished || pendingRequests > 0) return;
      finished = true;
      tx.oncomplete?.({ target: tx } as unknown as Event);
    });
  };

  maybeComplete();
  return tx;
}

function createFakeDatabase(dbData: FakeDatabaseData): IDBDatabase {
  return {
    get objectStoreNames() {
      const names = Array.from(dbData.stores.keys());
      return {
        length: names.length,
        contains: (name: string) => dbData.stores.has(name),
        item: (i: number) => names[i] ?? null,
        [Symbol.iterator]: () => names[Symbol.iterator](),
      } as unknown as DOMStringList;
    },
    createObjectStore(name: string, options?: IDBObjectStoreParameters) {
      const keyPath = typeof options?.keyPath === 'string' ? options.keyPath : 'id';
      if (!dbData.stores.has(name)) {
        dbData.stores.set(name, { keyPath, records: new Map() });
      }
      return {} as IDBObjectStore;
    },
    transaction(storeNames: string | string[], mode: IDBTransactionMode = 'readonly') {
      return createFakeTransaction(dbData, storeNames, mode);
    },
    close() {
      // No-op in memory.
    },
  } as unknown as IDBDatabase;
}

export function installFakeIndexedDb(): void {
  const fakeFactory = {
    open(name: string, version = 1): IDBOpenDBRequest {
      const req = {
        result: undefined as unknown as IDBDatabase,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        readyState: 'pending',
      } as unknown as IDBOpenDBRequest;

      queueMicrotask(() => {
        let dbData = databases.get(name);
        const needsUpgrade = !dbData || version > dbData.version;
        if (!dbData) {
          dbData = { version, stores: new Map() };
          databases.set(name, dbData);
        } else if (version > dbData.version) {
          dbData.version = version;
        }

        const db = createFakeDatabase(dbData);
        (req as { result: IDBDatabase }).result = db;
        (req as { readyState: string }).readyState = 'done';

        if (needsUpgrade) {
          req.onupgradeneeded?.({ target: req } as unknown as IDBVersionChangeEvent);
        }
        req.onsuccess?.({ target: req } as unknown as Event);
      });

      return req;
    },
    deleteDatabase(name: string): IDBOpenDBRequest {
      const req = createRequest<undefined>() as unknown as IDBOpenDBRequest;
      queueMicrotask(() => {
        databases.delete(name);
        req.onsuccess?.({ target: req } as unknown as Event);
      });
      return req;
    },
  } as unknown as IDBFactory;

  Object.defineProperty(globalThis, 'indexedDB', {
    value: fakeFactory,
    configurable: true,
    writable: true,
  });
}

export function resetFakeIndexedDb(): void {
  databases.clear();
}

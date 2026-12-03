import type { OutboxRecord, OutboxStorage } from './types';

/** In-memory storage for unit tests and non-browser environments. */
export class MemoryOutboxStorage implements OutboxStorage {
  private readonly records = new Map<string, OutboxRecord>();

  public get(key: string): Promise<OutboxRecord | undefined> {
    return Promise.resolve(this.records.get(key));
  }

  public put(record: OutboxRecord): Promise<void> {
    this.records.set(record.key, record);
    return Promise.resolve();
  }

  public getAll(): Promise<OutboxRecord[]> {
    return Promise.resolve([...this.records.values()]);
  }

  public delete(key: string): Promise<void> {
    this.records.delete(key);
    return Promise.resolve();
  }

  public count(): Promise<number> {
    return Promise.resolve(this.records.size);
  }

  public clear(): Promise<void> {
    this.records.clear();
    return Promise.resolve();
  }
}

/** Browser IndexedDB storage. One object store keyed by the idempotency key. */
export class IndexedDbOutboxStorage implements OutboxStorage {
  public constructor(
    private readonly dbName = 'vinxa-outbox',
    private readonly storeName = 'records',
  ) {}

  public async get(key: string): Promise<OutboxRecord | undefined> {
    return this.run<OutboxRecord | undefined>('readonly', (store) =>
      store.get(key) as IDBRequest<unknown>,
    );
  }

  public async put(record: OutboxRecord): Promise<void> {
    await this.run('readwrite', (store) => store.put(record) as IDBRequest<unknown>);
  }

  public async getAll(): Promise<OutboxRecord[]> {
    const records = await this.run<OutboxRecord[]>('readonly', (store) =>
      store.getAll() as IDBRequest<unknown>,
    );
    return records ?? [];
  }

  public async delete(key: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(key) as IDBRequest<unknown>);
  }

  public async count(): Promise<number> {
    const count = await this.run<number>('readonly', (store) => store.count() as IDBRequest<unknown>);
    return count ?? 0;
  }

  public async clear(): Promise<void> {
    await this.run('readwrite', (store) => store.clear() as IDBRequest<unknown>);
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    });
  }

  private async run<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<unknown>,
  ): Promise<T | undefined> {
    const db = await this.open();
    try {
      return await new Promise<T | undefined>((resolve, reject) => {
        const transaction = db.transaction(this.storeName, mode);
        const store = transaction.objectStore(this.storeName);

        let request: IDBRequest<unknown>;
        try {
          request = action(store);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }

        transaction.oncomplete = () => resolve(request.result as T | undefined);
        transaction.onerror = () =>
          reject(transaction.error ?? new Error('IndexedDB transaction failed'));
        transaction.onabort = () =>
          reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
      });
    } finally {
      db.close();
    }
  }
}

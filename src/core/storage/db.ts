import { openDB, type IDBPDatabase } from 'idb';

// IndexedDB wrapper with in-memory fallback (private mode / no IDB).
// All data stays on this device; nothing is uploaded.

let dbPromise: Promise<IDBPDatabase> | null = null;
const memory = new Map<string, unknown>();

function getDb(): Promise<IDBPDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB('vaultmind', 1, {
      upgrade(db) {
        db.createObjectStore('kv');
      },
    }).catch(() => {
      dbPromise = null;
      throw new Error('IndexedDB unavailable');
    });
  }
  return dbPromise;
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = getDb();
    if (!db) return memory.get(key) as T | undefined;
    return (await (await db).get('kv', key)) as T | undefined;
  } catch {
    return memory.get(key) as T | undefined;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  memory.set(key, value);
  try {
    const db = getDb();
    if (db) await (await db).put('kv', value, key);
  } catch {
    /* in-memory fallback already saved */
  }
}

export async function kvClear(): Promise<void> {
  memory.clear();
  try {
    const db = getDb();
    if (db) await (await db).clear('kv');
  } catch {
    /* ignore */
  }
}

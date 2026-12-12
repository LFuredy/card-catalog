// Tiny IndexedDB wrapper. All data stays on this device until Supabase is set up.
import type {
  ActivityEntry,
  CardIdentity,
  OwnedCard,
  StorageContainer,
  StoredImage,
} from "./types";

const DB_NAME = "card-catalog";
const DB_VERSION = 1;

export type StoreName = "identities" | "owned" | "containers" | "images" | "activity";

type StoreTypes = {
  identities: CardIdentity;
  owned: OwnedCard;
  containers: StorageContainer;
  images: StoredImage;
  activity: ActivityEntry;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ["identities", "owned", "containers", "images", "activity"]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted"));
  });
}

export async function getAll<S extends StoreName>(store: S): Promise<StoreTypes[S][]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as StoreTypes[S][]);
    req.onerror = () => reject(req.error);
  });
}

export async function get<S extends StoreName>(
  store: S,
  id: string,
): Promise<StoreTypes[S] | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result as StoreTypes[S] | undefined);
    req.onerror = () => reject(req.error);
  });
}

/** Writes several records across stores in ONE transaction (all or nothing). */
export async function putMany(
  writes: { [S in StoreName]?: StoreTypes[S][] },
): Promise<void> {
  const db = await openDb();
  const stores = Object.keys(writes) as StoreName[];
  if (stores.length === 0) return;
  const tx = db.transaction(stores, "readwrite");
  for (const s of stores) {
    for (const rec of writes[s] ?? []) tx.objectStore(s).put(rec);
  }
  await done(tx);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function now(): string {
  return new Date().toISOString();
}

/** Ask the browser not to evict our data (Safari can clear site data that isn't used). */
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

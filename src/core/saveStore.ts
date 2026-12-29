import type { SaveHealth, SaveState, VoyageSummary } from "./types";
import { SAVE_SCHEMA_VERSION } from "./types";
import { FogOfWar } from "./fogOfWar";

export const SAVE_DB_NAME = "galewake-saves";
export const SAVE_STORE_NAME = "voyages";
export const SAVE_RECORD_KEY = "current";
export const LOCAL_STORAGE_KEY = "galewake.save.v1";
export const INDEXED_DB_OPEN_TIMEOUT_MS = 1500;

export interface KeyValueAdapter {
  readonly backend: SaveHealth["backend"];
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryAdapter implements KeyValueAdapter {
  readonly backend = "memory" as const;
  private readonly data = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}

export class LocalStorageAdapter implements KeyValueAdapter {
  readonly backend = "localstorage" as const;

  constructor(private readonly storage: Storage) {}

  async get(key: string): Promise<string | null> {
    return this.storage.getItem(key);
  }

  async set(key: string, value: string): Promise<void> {
    this.storage.setItem(key, value);
  }

  async delete(key: string): Promise<void> {
    this.storage.removeItem(key);
  }
}

export class IndexedDbAdapter implements KeyValueAdapter {
  readonly backend = "indexeddb" as const;

  constructor(
    private readonly indexedDB: IDBFactory,
    private readonly dbName = SAVE_DB_NAME,
  ) {}

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error("IndexedDB open timed out"));
        }
      }, INDEXED_DB_OPEN_TIMEOUT_MS);
      const finish = (error: Error | null, db?: IDBDatabase) => {
        if (settled) {
          db?.close();
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (error || !db) {
          reject(error ?? new Error("IndexedDB open failed"));
          return;
        }
        resolve(db);
      };
      const request = this.indexedDB.open(this.dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SAVE_STORE_NAME)) {
          db.createObjectStore(SAVE_STORE_NAME);
        }
      };
      request.onblocked = () => finish(new Error("IndexedDB open blocked"));
      request.onsuccess = () => finish(null, request.result);
      request.onerror = () => finish(request.error ?? new Error("IndexedDB open failed"));
    });
  }

  async get(key: string): Promise<string | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE_NAME, "readonly");
      const request = tx.objectStore(SAVE_STORE_NAME).get(key);
      request.onsuccess = () => {
        const value = request.result;
        resolve(typeof value === "string" ? value : null);
      };
      request.onerror = () => reject(request.error ?? new Error("IndexedDB get failed"));
    });
  }

  async set(key: string, value: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE_NAME, "readwrite");
      tx.objectStore(SAVE_STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB set failed"));
    });
  }

  async delete(key: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SAVE_STORE_NAME, "readwrite");
      tx.objectStore(SAVE_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
    });
  }
}

export function migrateSave(raw: unknown): SaveState {
  if (!raw || typeof raw !== "object") {
    throw new Error("Save payload is not an object");
  }
  const record = raw as Record<string, unknown>;
  const version = record.version;
  if (version === SAVE_SCHEMA_VERSION) {
    return assertSaveState(record);
  }
  if (version === 0 || version === undefined) {
    return migrateFromV0(record);
  }
  throw new Error(`Unsupported save schema version: ${String(version)}`);
}

function migrateFromV0(record: Record<string, unknown>): SaveState {
  const migrated = {
    ...record,
    version: SAVE_SCHEMA_VERSION,
    playtimeMs: typeof record.playtimeMs === "number" ? record.playtimeMs : 0,
  };
  return assertSaveState(migrated);
}

function assertSaveState(record: Record<string, unknown>): SaveState {
  if (record.version !== SAVE_SCHEMA_VERSION) {
    throw new Error("Save failed schema assertion");
  }
  if (typeof record.voyageId !== "string") {
    throw new Error("Save is missing voyageId");
  }
  if (!record.fog || typeof record.fog !== "object") {
    throw new Error("Save is missing fog snapshot");
  }
  const save = record as unknown as SaveState;
  if (save.upgrades && typeof save.upgrades.cannon !== "number") {
    save.upgrades.cannon = 0;
  }
  return save;
}

export function summarizeSave(state: SaveState): VoyageSummary {
  const fog = FogOfWar.deserialize(state.fog);
  return {
    voyageId: state.voyageId,
    updatedAt: state.updatedAt,
    gold: state.gold,
    heat: state.heat,
    claimedIslandCount: state.claimedIslandIds.length,
    discoveredIslandCount: state.discoveredIslandIds.length,
    defeatedBossCount: Object.values(state.bosses).filter((boss) => boss.defeated)
      .length,
    explorationPercent: fog.explorationPercent(),
    ending: state.ending,
    playtimeMs: state.playtimeMs,
    dockedIslandId: state.player.dockedIslandId,
  };
}

export class SaveStore {
  constructor(private adapter: KeyValueAdapter) {}

  get backend(): SaveHealth["backend"] {
    return this.adapter.backend;
  }

  async save(state: SaveState): Promise<SaveState> {
    const next: SaveState = {
      ...state,
      version: SAVE_SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    await this.adapter.set(SAVE_RECORD_KEY, JSON.stringify(next));
    if (this.adapter.backend !== "localstorage") {
      try {
        const fallback = resolveLocalStorage();
        if (fallback) {
          fallback.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Fallback write is best-effort; primary store already succeeded.
      }
    }
    return next;
  }

  async load(): Promise<SaveState | null> {
    const primary = await this.adapter.get(SAVE_RECORD_KEY);
    if (primary) {
      return migrateSave(JSON.parse(primary) as unknown);
    }
    if (this.adapter.backend !== "localstorage") {
      const fallback = resolveLocalStorage();
      const raw = fallback?.getItem(LOCAL_STORAGE_KEY) ?? null;
      if (raw) {
        return migrateSave(JSON.parse(raw) as unknown);
      }
    }
    return null;
  }

  async hasSave(): Promise<boolean> {
    return (await this.load()) !== null;
  }

  async continueSummary(): Promise<VoyageSummary | null> {
    const state = await this.load();
    return state ? summarizeSave(state) : null;
  }

  async reset(): Promise<void> {
    await this.adapter.delete(SAVE_RECORD_KEY);
    const fallback = resolveLocalStorage();
    fallback?.removeItem(LOCAL_STORAGE_KEY);
  }

  async healthCheck(): Promise<SaveHealth> {
    try {
      const loaded = await this.load();
      return {
        ok: true,
        backend: this.adapter.backend,
        hasSave: loaded !== null,
        schemaVersion: loaded?.version ?? null,
        message: loaded
          ? `Save ${loaded.voyageId} ready (schema v${loaded.version})`
          : "No voyage saved yet",
      };
    } catch (error) {
      return {
        ok: false,
        backend: this.adapter.backend,
        hasSave: false,
        schemaVersion: null,
        message: error instanceof Error ? error.message : "Save health check failed",
      };
    }
  }
}

export async function createDefaultSaveStore(): Promise<SaveStore> {
  const indexed = resolveIndexedDb();
  if (indexed) {
    try {
      const adapter = new IndexedDbAdapter(indexed);
      await adapter.get(SAVE_RECORD_KEY);
      return new SaveStore(adapter);
    } catch {
      // Fall through to localStorage / memory.
    }
  }
  const storage = resolveLocalStorage();
  if (storage) {
    return new SaveStore(new LocalStorageAdapter(storage));
  }
  return new SaveStore(new MemoryAdapter());
}

function resolveIndexedDb(): IDBFactory | null {
  try {
    if (typeof indexedDB !== "undefined") {
      return indexedDB;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveLocalStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

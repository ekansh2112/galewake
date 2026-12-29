import { beforeEach, describe, expect, it } from "vitest";
import { FogOfWar } from "../src/core/fogOfWar";
import { createNewSave } from "../src/core/gameSession";
import {
  IndexedDbAdapter,
  LocalStorageAdapter,
  MemoryAdapter,
  SaveStore,
  migrateSave,
} from "../src/core/saveStore";
import { SAVE_SCHEMA_VERSION } from "../src/core/types";

class FakeStorage implements Storage {
  private readonly data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("saveStore", () => {
  let store: SaveStore;

  beforeEach(() => {
    store = new SaveStore(new MemoryAdapter());
  });

  it("round-trips a voyage through the memory adapter", async () => {
    const fog = new FogOfWar();
    const save = createNewSave(fog, 1_700_000_000_000);
    save.gold = 240;
    await store.save(save);
    const loaded = await store.load();
    expect(loaded?.voyageId).toBe(save.voyageId);
    expect(loaded?.gold).toBe(240);
    expect(loaded?.version).toBe(SAVE_SCHEMA_VERSION);
    const summary = await store.continueSummary();
    expect(summary?.gold).toBe(240);
    expect(summary?.claimedIslandCount).toBe(1);
  });

  it("supports localStorage fallback, reset, and health checks", async () => {
    const local = new SaveStore(new LocalStorageAdapter(new FakeStorage()));
    const healthEmpty = await local.healthCheck();
    expect(healthEmpty.ok).toBe(true);
    expect(healthEmpty.hasSave).toBe(false);
    await local.save(createNewSave(new FogOfWar(), 50));
    expect(await local.hasSave()).toBe(true);
    await local.reset();
    expect(await local.hasSave()).toBe(false);
    const health = await local.healthCheck();
    expect(health.backend).toBe("localstorage");
    expect(health.message).toMatch(/No voyage/);
  });

  it("migrates a v0 payload onto schema v1", () => {
    const fog = new FogOfWar();
    const current = createNewSave(fog, 99);
    const legacy = { ...current, version: 0 };
    const migrated = migrateSave(legacy);
    expect(migrated.version).toBe(1);
    expect(migrated.voyageId).toBe(current.voyageId);
  });

  it("rejects unknown future schema versions", () => {
    expect(() => migrateSave({ version: 99, voyageId: "x" })).toThrow(
      /Unsupported save schema/,
    );
  });
});

describe("saveStore indexedDB", () => {
  it("persists through an IndexedDB adapter when the factory exists", async () => {
    const { indexedDB } = await import("fake-indexeddb");
    const adapter = new IndexedDbAdapter(indexedDB, "galewake-test-db");
    const store = new SaveStore(adapter);
    const save = createNewSave(new FogOfWar(), 77);
    await store.save(save);
    const loaded = await store.load();
    expect(loaded?.voyageId).toBe(save.voyageId);
    const health = await store.healthCheck();
    expect(health.ok).toBe(true);
    expect(health.backend).toBe("indexeddb");
  });

  it("times out a hung IndexedDB open so boot can fall back", async () => {
    const hanging = {
      open() {
        return {
          set onupgradeneeded(_handler: unknown) {},
          set onsuccess(_handler: unknown) {},
          set onerror(_handler: unknown) {},
          set onblocked(_handler: unknown) {},
        };
      },
    } as unknown as IDBFactory;
    const adapter = new IndexedDbAdapter(hanging, "galewake-hang-db");
    const started = Date.now();
    await expect(adapter.get("current")).rejects.toThrow(/timed out/);
    expect(Date.now() - started).toBeLessThan(4000);
  });
});

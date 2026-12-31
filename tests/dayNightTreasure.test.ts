import { describe, expect, it } from "vitest";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";
import { DAY_CYCLE_MS, dayNightAt, nightSightFactor } from "../src/core/dayNight";
import { treasureSpot } from "../src/core/treasure";
import { getIslandLayout, isWalkable, reachableFrom } from "../src/core/islandLayout";
import { readSeaObjective } from "../src/core/seaObjective";
import { ISLANDS } from "../src/core/worldData";

function session(): GameSession {
  const s = new GameSession(new SaveStore(new MemoryAdapter()), 7);
  s.startNewVoyage(1000);
  return s;
}

describe("day and night", () => {
  it("starts a voyage in daylight and comes round to night and back", () => {
    expect(dayNightAt(0).label).toBe("day");
    const labels = new Set<string>();
    for (let t = 0; t < DAY_CYCLE_MS; t += DAY_CYCLE_MS / 200) labels.add(dayNightAt(t).label);
    expect([...labels].sort()).toEqual(["dawn", "day", "dusk", "night"]);
    expect(dayNightAt(DAY_CYCLE_MS).phase).toBeCloseTo(dayNightAt(0).phase);
  });

  it("jumps the clock to a phase without going backwards", () => {
    const s = session();
    const before = s.snapshot.playtimeMs;
    s.setDayPhase(0.75);
    expect(s.dayNight().label).toBe("night");
    expect(s.dayNight().night).toBeCloseTo(1);
    expect(s.snapshot.playtimeMs).toBeGreaterThan(before);
  });

  it("shortens a lookout's sight at night only", () => {
    expect(nightSightFactor(0)).toBe(1);
    expect(nightSightFactor(1)).toBeCloseTo(0.65);
  });
});

describe("treasure maps", () => {
  it("puts every island's X on open ground the captain can walk to", () => {
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      const reach = reachableFrom(layout, false);
      for (const seed of [0, 7, 123456]) {
        const spot = treasureSpot(layout, seed);
        expect(isWalkable(layout, spot.x, spot.y, 16), `${island.id} seed ${seed}`).toBe(true);
        expect(reach(spot.x, spot.y), `${island.id} seed ${seed}`).toBe(true);
      }
    }
  });

  it("points the compass at the X and pays out once when dug", () => {
    const s = session();
    s.grantTreasureMap("cinder-shoals");
    const objective = readSeaObjective(s.snapshot, { x: 3200, y: 3200 });
    expect(objective.islandId).toBe("cinder-shoals");
    expect(objective.banner).toMatch(/TREASURE MAP: Sail .+ to Cinder Shoals/);
    expect(s.digTreasure("lantern-quay")).toBe(0);
    const gold = s.snapshot.gold;
    const found = s.digTreasure("cinder-shoals");
    expect(found).toBeGreaterThan(0);
    expect(s.snapshot.gold).toBe(gold + found);
    expect(s.treasure).toBeNull();
    expect(s.digTreasure("cinder-shoals")).toBe(0);
  });

  it("keeps the map in the save", async () => {
    const store = new SaveStore(new MemoryAdapter());
    const s = new GameSession(store, 7);
    s.startNewVoyage(1000);
    const islandId = s.takeTreasureMap();
    await s.autosave();
    const again = new GameSession(store, 7);
    await again.continueVoyage();
    expect(again.treasure?.islandId).toBe(islandId);
  });
});

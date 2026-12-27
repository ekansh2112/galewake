import { describe, expect, it } from "vitest";
import { collectNearby, densityHolds, generateChunk, nearestContentDistance, spawnPoint, starterFort, worldHasNoBounds } from "../src/core/chunks";
import { KNOT_TO_SPEED } from "../src/core/constants";
import { sailStats } from "../src/core/upgrades";

describe("infinite chunk generation", () => {
  it("rebuilds the same chunk from the same seed", () => {
    const a = generateChunk(424242, 3, -2);
    const b = generateChunk(424242, 3, -2);
    expect(a).toEqual(b);
  });

  it("changes layout when the chunk or seed changes", () => {
    const a = generateChunk(424242, 3, -2);
    const b = generateChunk(424242, 4, -2);
    const c = generateChunk(99, 3, -2);
    expect(JSON.stringify(a.loot)).not.toBe(JSON.stringify(b.loot));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it("streams far-away sectors with no hard world rim", () => {
    expect(worldHasNoBounds()).toBe(true);
    const far = generateChunk(7, 80, -64);
    expect(far.cx).toBe(80);
    expect(far.cy).toBe(-64);
    const nearby = collectNearby(7, 80 * 148, -64 * 148, 2);
    expect(nearby.loot.length + nearby.forts.length + nearby.npcs.length).toBeGreaterThan(0);
  });

  it("keeps a fort, loot, or rival within five seconds of sailing", () => {
    const samples = [
      { x: 0, y: 0 },
      spawnPoint(424242),
      { x: 420, y: -180 },
      { x: -960, y: 740 },
      { x: 2400, y: 1800 },
    ];
    expect(densityHolds(424242, samples, 1)).toBe(true);
    const reach = sailStats(1).knots * KNOT_TO_SPEED * 5;
    expect(nearestContentDistance(424242, 12, 18)).toBeLessThanOrEqual(reach + 8);
  });

  it("places the starter raid fort away from the spawn shield pocket", () => {
    const fort = starterFort(424242);
    const spawn = spawnPoint(424242);
    expect(Math.hypot(fort.x, fort.y)).toBeGreaterThan(150);
    expect(Math.hypot(fort.x - spawn.x, fort.y - spawn.y)).toBeGreaterThan(200);
    expect(Math.hypot(fort.x - spawn.x, fort.y - spawn.y)).toBeLessThan(240);
  });
});

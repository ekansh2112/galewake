import { describe, expect, it } from "vitest";
import { seasonFromDate } from "../src/core/season";
import { generateWorld, worldFingerprint } from "../src/core/world";
import { zoneAt } from "../src/core/zones";
import { ZONE_BOUNDS } from "../src/core/constants";

describe("deterministic weekly world", () => {
  it("builds the same ocean from the same seed", () => {
    const season = seasonFromDate(new Date("2026-12-27T12:00:00Z"));
    const a = generateWorld(season.seed, season);
    const b = generateWorld(season.seed, season);
    expect(worldFingerprint(a)).toBe(worldFingerprint(b));
    expect(a.islands).toHaveLength(b.islands.length);
    expect(a.homePort).toEqual({ x: 0, y: 0 });
  });

  it("changes layout when the ISO week seed changes", () => {
    const weekA = seasonFromDate(new Date("2026-12-21T12:00:00Z"));
    const weekB = seasonFromDate(new Date("2026-12-28T12:00:00Z"));
    expect(weekA.seed).not.toBe(weekB.seed);
    const a = generateWorld(weekA.seed, weekA);
    const b = generateWorld(weekB.seed, weekB);
    expect(worldFingerprint(a)).not.toBe(worldFingerprint(b));
  });

  it("places Home Port at the center and fills all four sea zones", () => {
    const season = seasonFromDate(new Date("2026-12-27T12:00:00Z"));
    const world = generateWorld(season.seed, season);
    expect(zoneAt(0, 0)).toBe(1);
    expect(zoneAt(ZONE_BOUNDS[1] + 10, 0)).toBe(2);
    expect(zoneAt(ZONE_BOUNDS[2] + 10, 0)).toBe(3);
    expect(zoneAt(ZONE_BOUNDS[3] + 10, 0)).toBe(4);

    const zones = new Set(world.islands.map((island) => island.zone));
    expect(zones).toEqual(new Set([1, 2, 3, 4]));
    expect(world.islands.some((i) => i.biome === "coral_atoll")).toBe(true);
    expect(world.islands.some((i) => i.biome === "brass_observatory")).toBe(true);
    expect(world.islands.some((i) => i.biome === "obsidian_caldera")).toBe(true);
    expect(world.islands.some((i) => i.biome === "glacier_spire")).toBe(true);
    expect(world.geysers.length).toBeGreaterThan(0);
    expect(world.gyres.length).toBeGreaterThan(0);
    expect(world.cutters.length).toBeGreaterThan(0);
    expect(world.ribbons.length).toBeGreaterThan(0);
    expect(world.forts.length).toBeGreaterThanOrEqual(4);
    expect(world.crates.length).toBeGreaterThan(10);
  });

  it("keeps islands outside Home Port and inside the world rim", () => {
    const world = generateWorld(424242);
    for (const island of world.islands) {
      const r = Math.hypot(island.x, island.y);
      expect(r).toBeGreaterThan(300);
      expect(r).toBeLessThan(5200);
    }
  });
});

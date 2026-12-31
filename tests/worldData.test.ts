import { describe, expect, it } from "vitest";
import {
  BOSSES,
  ISLANDS,
  WORLD,
  allChoices,
  allRumors,
  allTargets,
  dockPoint,
  dockableIslandAt,
  getBoss,
  getBossForIsland,
  getIsland,
  islandAt,
} from "../src/core/worldData";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../src/core/types";

describe("worldData", () => {
  it("defines a 6400×6400 sea with six islands across three tiers", () => {
    expect(WORLD.width).toBe(WORLD_WIDTH);
    expect(WORLD.height).toBe(WORLD_HEIGHT);
    expect(ISLANDS).toHaveLength(6);
    expect(ISLANDS.map((island) => island.name)).toEqual([
      "Lantern Quay",
      "Cinder Shoals",
      "Bellmarket",
      "Glassreef",
      "Mirelight Mangrove",
      "Iron Spire",
    ]);
    expect(new Set(ISLANDS.map((island) => island.tier))).toEqual(new Set([1, 2, 3]));
  });

  it("places every island and dock inside the sea with unique biomes", () => {
    const biomes = new Set(ISLANDS.map((island) => island.biome));
    expect(biomes.size).toBe(6);
    for (const island of ISLANDS) {
      expect(island.position.x).toBeGreaterThan(island.radius);
      expect(island.position.y).toBeGreaterThan(island.radius);
      expect(island.position.x).toBeLessThan(WORLD_WIDTH - island.radius);
      expect(island.position.y).toBeLessThan(WORLD_HEIGHT - island.radius);
      expect(island.dockingRadius).toBeLessThan(island.radius);
      expect(island.lootTable.length).toBeGreaterThan(0);
      expect(island.choices.length).toBeGreaterThan(0);
      expect(island.targets).toHaveLength(3);
    }
  });

  it("defines all six island bosses with multi-phase HP thresholds", () => {
    expect(BOSSES.map((boss) => boss.name)).toEqual([
      "Harbor Reeve",
      "Kiln Colossus",
      "The Bellwarden",
      "Glass Tide Maw",
      "The Mire Cantor",
      "Admiral Veyra",
    ]);
    for (const boss of BOSSES) {
      expect(boss.phases.length).toBeGreaterThanOrEqual(3);
      expect(boss.phases[0]?.hpThreshold).toBe(1);
      expect(boss.attacks.length).toBeGreaterThanOrEqual(3);
      expect(getBossForIsland(boss.islandId).id).toBe(boss.id);
      const thresholds = boss.phases.map((phase) => phase.hpThreshold);
      expect(thresholds).toEqual([...thresholds].sort((a, b) => b - a));
    }
  });

  it("looks up islands, bosses, rumors, choices, and docking", () => {
    expect(getIsland("lantern-quay").bossId).toBe("harbor-reeve");
    expect(getBoss("admiral-veyra").islandId).toBe("iron-spire");
    expect(allTargets()).toHaveLength(18);
    expect(allRumors().length).toBeGreaterThanOrEqual(6);
    expect(allChoices()).toHaveLength(6);
    const quay = getIsland("lantern-quay");
    expect(islandAt(quay.position.x, quay.position.y)?.id).toBe("lantern-quay");
    expect(dockableIslandAt(dockPoint(quay).x, dockPoint(quay).y)?.id).toBe("lantern-quay");
    expect(dockableIslandAt(10, 10)).toBeUndefined();
  });
});

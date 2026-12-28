import { describe, expect, it } from "vitest";
import {
  ISLAND_LAYOUTS,
  getIslandLayout,
  isInWater,
  isWalkable,
  rectsOverlap,
  shipRect,
} from "../src/core/islandLayout";
import { ISLANDS } from "../src/core/worldData";

describe("island layouts", () => {
  it("covers all six islands with a water-docked ship and a walkable spawn", () => {
    expect(Object.keys(ISLAND_LAYOUTS)).toHaveLength(6);
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      expect(isWalkable(layout, layout.spawn.x, layout.spawn.y)).toBe(true);
      expect(isInWater(layout, layout.ship.x, layout.ship.y)).toBe(true);
      expect(rectsOverlap(shipRect(layout), layout.land)).toBe(false);
      expect(rectsOverlap(shipRect(layout), layout.pier)).toBe(false);
      expect(shipRect(layout).x + shipRect(layout).w).toBeLessThan(layout.pier.x);
      expect(layout.ship.x).toBeLessThan(layout.water.w);
      expect(layout.mapWidth).toBeGreaterThanOrEqual(1280);
      expect(layout.mapHeight).toBeGreaterThanOrEqual(720);
      expect(isWalkable(layout, layout.npc.x, layout.npc.y)).toBe(true);
      for (const npc of layout.extraNpcs) {
        expect(isWalkable(layout, npc.x, npc.y)).toBe(true);
      }
      expect(isWalkable(layout, layout.bossGate.x, layout.bossGate.y + 70)).toBe(true);
      for (const chest of layout.chests) {
        expect(isWalkable(layout, chest.x, chest.y)).toBe(true);
      }
      for (const collider of layout.colliders) {
        expect(isWalkable(layout, layout.spawn.x, layout.spawn.y)).toBe(true);
        expect(
          layout.spawn.x >= collider.x &&
            layout.spawn.x <= collider.x + collider.w &&
            layout.spawn.y >= collider.y &&
            layout.spawn.y <= collider.y + collider.h,
        ).toBe(false);
      }
    }
  });

  it("keeps the Lantern Quay ship moored in water beside the pier", () => {
    const layout = getIslandLayout("lantern-quay");
    const hull = shipRect(layout);
    expect(layout.mapWidth).toBe(1600);
    expect(layout.mapHeight).toBe(720);
    expect(hull.x).toBeGreaterThanOrEqual(0);
    expect(hull.x + hull.w).toBeLessThan(layout.water.w);
    expect(hull.x + hull.w).toBeLessThanOrEqual(layout.pier.x);
    expect(hull.y).toBeGreaterThan(layout.pier.y - 40);
    expect(hull.y + hull.h).toBeLessThan(layout.pier.y + layout.pier.h + 40);
    expect(isWalkable(layout, layout.spawn.x, layout.spawn.y)).toBe(true);
    expect(isOnPierSafe(layout)).toBe(true);
  });
});

function isOnPierSafe(layout: ReturnType<typeof getIslandLayout>): boolean {
  const pierMidX = layout.pier.x + layout.pier.w / 2;
  const pierMidY = layout.pier.y + layout.pier.h / 2;
  return pierMidX > layout.water.w - 60 && pierMidX < layout.land.x + 80 && pierMidY > 300;
}

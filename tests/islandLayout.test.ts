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
      expect(isWalkable(layout, layout.npc.x, layout.npc.y)).toBe(true);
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
});

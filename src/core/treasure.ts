import { isWalkable, reachableFrom, rectContains, type IslandLayout } from "./islandLayout";

/** How close the captain must stand to dig at the X. */
export const DIG_RANGE = 70;

/**
 * Where a treasure map's X lies on an island: open ground in the wilds that the captain can
 * walk to from the pier without the boss gate, away from paths, chosen by the map's seed.
 */
export function treasureSpot(layout: IslandLayout, seed: number): { x: number; y: number } {
  const reach = reachableFrom(layout, false);
  const spots: Array<{ x: number; y: number }> = [];
  for (const area of layout.wilds) {
    for (let y = area.y + 48; y < area.y + area.h - 48; y += 96) {
      for (let x = area.x + 48; x < area.x + area.w - 48; x += 96) {
        if (!isWalkable(layout, x, y, 30)) continue;
        if (layout.paths.some((p) => rectContains(p, x, y, 24))) continue;
        if (layout.lakes.some((l) => rectContains(l, x, y, 40))) continue;
        if (layout.hazards.some((h) => rectContains(h, x, y, 40))) continue;
        if (!reach(x, y)) continue;
        spots.push({ x, y });
      }
    }
  }
  if (spots.length === 0) return { x: layout.favourNpc.x + 120, y: layout.favourNpc.y + 60 };
  return spots[Math.abs(Math.floor(seed)) % spots.length]!;
}

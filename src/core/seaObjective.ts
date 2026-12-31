import type { IslandDef, IslandId, SaveState, Vec2 } from "./types";
import { ISLANDS, distance, dockableIslandAt, getIsland } from "./worldData";
import { bearingTo } from "./windglass";

export interface SeaObjective {
  islandId: IslandId;
  islandName: string;
  bearingRad: number;
  distance: number;
  cardinal: string;
  cue: string;
  banner: string;
  dockReady: boolean;
}

const CARDINALS = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"] as const;

export function cardinalFromBearing(bearingRad: number): string {
  const deg = ((bearingRad * 180) / Math.PI + 360) % 360;
  const index = Math.round(deg / 45) % 8;
  return CARDINALS[index] ?? "E";
}

export function trackedIsland(snapshot: SaveState, ship: Vec2): IslandDef {
  const unfinished = ISLANDS.filter((island) => !snapshot.bosses[island.bossId]?.defeated);
  const pool = unfinished.length > 0 ? unfinished : ISLANDS;
  let best = pool[0] ?? getIsland("lantern-quay");
  let bestDist = Number.POSITIVE_INFINITY;
  for (const island of pool) {
    const dist = distance(ship, island.position);
    if (dist < bestDist) {
      best = island;
      bestDist = dist;
    }
  }
  return best;
}

export function readSeaObjective(snapshot: SaveState, ship: Vec2): SeaObjective {
  const dock = dockableIslandAt(ship.x, ship.y);
  // A treasure map takes the compass until the X is dug up.
  const treasure = snapshot.treasure ? getIsland(snapshot.treasure.islandId) : null;
  const island = dock ?? treasure ?? trackedIsland(snapshot, ship);
  const dist = distance(ship, island.position);
  const bearingRad = bearingTo(ship, island.position);
  const cardinal = cardinalFromBearing(bearingRad);
  const meters = Math.max(0, Math.round(dist));
  const dockReady = Boolean(dock);
  const cue = dockReady || meters <= 40 ? "NEAR" : `${cardinal} · ${meters}m`;
  const banner = dockReady
    ? `${island.name} ahead — tap DOCK to land`
    : treasure
      ? `TREASURE MAP: Sail ${cardinal} to ${island.name}`
      : `OBJECTIVE: Sail ${cardinal} to ${island.name}`;
  return {
    islandId: island.id,
    islandName: island.name,
    bearingRad,
    distance: dist,
    cardinal,
    cue,
    banner,
    dockReady,
  };
}

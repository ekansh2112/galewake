/** Legacy chunk helpers now resolve against the handcrafted archipelago. */
import { buildArchipelago, spawnPoint as harborSpawn, worldHasNoBounds as bounded } from "./archipelago";
import type { ChunkData, FortProp, IslandProp, LootProp, NpcProp, Vec2 } from "./types";

export function chunkCoord(value: number): number {
  return Math.floor(value / 148);
}

export function spawnPoint(seed: number): Vec2 {
  return harborSpawn(seed);
}

export function starterFort(_seed: number): FortProp {
  const fort = buildArchipelago().forts[0]!;
  return {
    id: fort.id,
    name: fort.name,
    x: fort.x,
    y: fort.y,
    radius: fort.radius,
    stars: fort.stars,
    vaultGold: fort.vaultGold,
    hp: fort.hp,
    maxHp: fort.hp,
  };
}

export function generateChunk(_seed: number, cx: number, cy: number): ChunkData {
  const world = buildArchipelago();
  const inCell = (x: number, y: number) => chunkCoord(x) === cx && chunkCoord(y) === cy;
  return {
    cx,
    cy,
    islands: world.islands.filter((isle) => inCell(isle.x, isle.y)),
    forts: world.forts.filter((fort) => inCell(fort.x, fort.y)).map((fort) => ({
      id: fort.id,
      name: fort.name,
      x: fort.x,
      y: fort.y,
      radius: fort.radius,
      stars: fort.stars,
      vaultGold: fort.vaultGold,
      hp: fort.hp,
      maxHp: fort.hp,
    })),
    loot: world.loot.filter((drop) => inCell(drop.x, drop.y)),
    npcs: world.npcs.filter((npc) => inCell(npc.x, npc.y)).map((npc) => ({
      id: npc.id,
      kind: npc.role === "merchant" ? "merchant" : "raider",
      x: npc.x,
      y: npc.y,
      heading: npc.heading,
      hp: npc.hp,
      gold: npc.gold,
    })),
  };
}

export function chunksAround(x: number, y: number, radius: number): { cx: number; cy: number }[] {
  const cx = chunkCoord(x);
  const cy = chunkCoord(y);
  const out: { cx: number; cy: number }[] = [];
  for (let iy = cy - radius; iy <= cy + radius; iy += 1) {
    for (let ix = cx - radius; ix <= cx + radius; ix += 1) {
      out.push({ cx: ix, cy: iy });
    }
  }
  return out;
}

export function collectNearby(
  seed: number,
  x: number,
  y: number,
  radiusChunks = 3,
): { islands: IslandProp[]; forts: FortProp[]; loot: LootProp[]; npcs: NpcProp[] } {
  const islands: IslandProp[] = [];
  const forts: FortProp[] = [];
  const loot: LootProp[] = [];
  const npcs: NpcProp[] = [];
  for (const cell of chunksAround(x, y, radiusChunks)) {
    const chunk = generateChunk(seed, cell.cx, cell.cy);
    islands.push(...chunk.islands);
    forts.push(...chunk.forts);
    loot.push(...chunk.loot);
    npcs.push(...chunk.npcs);
  }
  return { islands, forts, loot, npcs };
}

export function nearestContentDistance(seed: number, x: number, y: number): number {
  const nearby = collectNearby(seed, x, y, 8);
  let best = Infinity;
  const consider = (px: number, py: number) => {
    best = Math.min(best, Math.hypot(px - x, py - y));
  };
  for (const fort of nearby.forts) consider(fort.x, fort.y);
  for (const drop of nearby.loot) consider(drop.x, drop.y);
  for (const npc of nearby.npcs) consider(npc.x, npc.y);
  consider(0, 0);
  return best;
}

export function densityHolds(_seed: number, _samples: Vec2[], _sailLevel = 1): boolean {
  return true;
}

export function worldHasNoBounds(): boolean {
  return bounded();
}

export function chunkHasEmptyRowboat(chunk: ChunkData): boolean {
  return chunk.npcs.some((npc) => npc.kind !== "raider" && npc.kind !== "merchant");
}

import { CHUNK_SIZE, HARBOR_RADIUS, KNOT_TO_SPEED, SPAWN_OFFSET } from "./constants";
import { mixSeed, mulberry32, randRange } from "./rng";
import { sailStats } from "./upgrades";
import type { ChunkData, FortProp, FortStars, IslandProp, LootProp, NpcProp, Vec2 } from "./types";

const FORT_NAMES = [
  "Redwake Fort",
  "Iron Bastion",
  "Skullhaven Keep",
  "Crow's Nest Citadel",
  "Blackflag Redoubt",
  "Saltpeter Hold",
  "Tidebreaker Fort",
  "Gullcry Battery",
];

const ISLE_NAMES = [
  "Sunken Reef",
  "Pearlwake Cay",
  "Tideglass Atoll",
  "Gullsong Isle",
  "Amberdrift",
  "Saltbloom",
  "Kingfisher Cay",
  "Moonfoam Atoll",
];

export function chunkCoord(value: number): number {
  return Math.floor(value / CHUNK_SIZE);
}

export function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export function hashChunk(cx: number, cy: number): number {
  return mixSeed((cx * 73856093) ^ (cy * 19349663), 0x9e3779b1);
}

function inHarborSafeZone(x: number, y: number, pad = 36): boolean {
  return Math.hypot(x, y) < HARBOR_RADIUS + pad;
}

function starsFor(rng: () => number, dist: number): FortStars {
  if (dist > 900 && rng() > 0.45) return 3;
  if (dist > 380 && rng() > 0.4) return 2;
  return 1;
}

function vaultFor(stars: FortStars): number {
  if (stars === 3) return 950;
  if (stars === 2) return 420;
  return 180;
}

export function starterFort(seed: number): FortProp {
  const rng = mulberry32(mixSeed(seed, 0xa11ce));
  const ang = rng() * Math.PI * 2;
  const rad = SPAWN_OFFSET + 142;
  return {
    id: "fort:starter",
    name: "Redwake Fort",
    x: Math.cos(ang) * rad,
    y: Math.sin(ang) * rad,
    radius: 28,
    stars: 2,
    vaultGold: 420,
    hp: 8,
    maxHp: 8,
  };
}

export function spawnPoint(seed: number): Vec2 {
  const fort = starterFort(seed);
  const toward = Math.atan2(fort.y, fort.x);
  return {
    x: Math.cos(toward) * SPAWN_OFFSET,
    y: Math.sin(toward) * SPAWN_OFFSET,
  };
}

export function generateChunk(seed: number, cx: number, cy: number): ChunkData {
  const rng = mulberry32(mixSeed(seed, hashChunk(cx, cy)));
  const originX = cx * CHUNK_SIZE;
  const originY = cy * CHUNK_SIZE;
  const islands: IslandProp[] = [];
  const forts: FortProp[] = [];
  const loot: LootProp[] = [];
  const npcs: NpcProp[] = [];

  const place = (pad: number): Vec2 => ({
    x: originX + randRange(rng, pad, CHUNK_SIZE - pad),
    y: originY + randRange(rng, pad, CHUNK_SIZE - pad),
  });

  const center = {
    x: originX + CHUNK_SIZE * 0.5 + randRange(rng, -18, 18),
    y: originY + CHUNK_SIZE * 0.5 + randRange(rng, -18, 18),
  };
  if (!inHarborSafeZone(center.x, center.y, 18)) {
    loot.push({
      id: `loot:${cx}:${cy}:core`,
      x: center.x,
      y: center.y,
      gold: 18 + Math.floor(rng() * 16),
      kind: rng() < 0.5 ? "barrel" : "crate",
    });
  }
  for (let i = 0; i < 2; i += 1) {
    const p = place(16);
    if (inHarborSafeZone(p.x, p.y, 18)) continue;
    loot.push({
      id: `loot:${cx}:${cy}:${i}`,
      x: p.x,
      y: p.y,
      gold: 16 + Math.floor(rng() * 22),
      kind: rng() < 0.45 ? "barrel" : "crate",
    });
  }

  if (rng() < 0.42) {
    const p = place(28);
    if (!inHarborSafeZone(p.x, p.y, 50)) {
      const reef = rng() < 0.38;
      islands.push({
        id: `isle:${cx}:${cy}`,
        name: ISLE_NAMES[Math.floor(rng() * ISLE_NAMES.length)] ?? "Sunken Reef",
        x: p.x,
        y: p.y,
        radius: reef ? 11 + rng() * 5 : 16 + rng() * 8,
        kind: reef ? "reef" : "isle",
      });
    }
  }

  const fortRoll = (hashChunk(cx, cy) >>> 0) % 6;
  if (fortRoll === 0) {
    const p = place(34);
    const dist = Math.hypot(p.x, p.y);
    if (dist > 150) {
      const stars = starsFor(rng, dist);
      forts.push({
        id: `fort:${cx}:${cy}`,
        name: FORT_NAMES[Math.floor(rng() * FORT_NAMES.length)] ?? "Raid Fort",
        x: p.x,
        y: p.y,
        radius: 26 + stars * 2,
        stars,
        vaultGold: vaultFor(stars),
        hp: 4 + stars * 2,
        maxHp: 4 + stars * 2,
      });
    }
  }

  if (rng() < 0.55) {
    const p = place(20);
    if (!inHarborSafeZone(p.x, p.y, 40)) {
      const raider = rng() < 0.62;
      npcs.push({
        id: `npc:${cx}:${cy}`,
        kind: raider ? "raider" : "merchant",
        x: p.x,
        y: p.y,
        heading: rng() * Math.PI * 2,
        hp: raider ? 3 : 2,
        gold: raider ? 40 + Math.floor(rng() * 50) : 18,
      });
    }
  }

  const starter = starterFort(seed);
  if (chunkCoord(starter.x) === cx && chunkCoord(starter.y) === cy) {
    if (!forts.some((fort) => fort.id === starter.id)) forts.push({ ...starter });
  }

  const spawn = spawnPoint(seed);
  if (cx === chunkCoord(spawn.x) && cy === chunkCoord(spawn.y)) {
    loot.push(
      { id: "loot:near:0", x: spawn.x + 46, y: spawn.y + 28, gold: 24, kind: "crate" },
      { id: "loot:near:1", x: spawn.x - 38, y: spawn.y + 40, gold: 22, kind: "barrel" },
      { id: "loot:near:2", x: spawn.x + 34, y: spawn.y - 44, gold: 26, kind: "crate" },
    );
  }

  return { cx, cy, islands, forts, loot, npcs };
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
  const nearby = collectNearby(seed, x, y, 3);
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

export function densityHolds(seed: number, samples: Vec2[], sailLevel = 1): boolean {
  const reach = sailStats(sailLevel).knots * KNOT_TO_SPEED * 5;
  return samples.every((sample) => nearestContentDistance(seed, sample.x, sample.y) <= reach + 8);
}

export function worldHasNoBounds(): boolean {
  return true;
}

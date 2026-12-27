import { biomeAt, silhouetteFor, type BiomeId } from "./biomes";
import { CHUNK_SIZE, HARBOR_RADIUS, KNOT_TO_SPEED, SPAWN_OFFSET } from "./constants";
import { mixSeed, mulberry32, randRange } from "./rng";
import { sailStats } from "./upgrades";
import type { ChunkData, FortProp, FortStars, IslandProp, LootProp, NpcProp, Vec2 } from "./types";

const FORT_NAMES: Record<BiomeId, string[]> = {
  sunlit_shoals: ["Sandy Watch", "Gullcry Battery", "Shoal Lookout", "Lantern Redoubt"],
  redwake_archipelago: ["Redwake Fort", "Tidebreaker Fort", "Skullhaven Keep", "Saltpeter Hold"],
  emerald_atolls: ["Lagoon Battery", "Pinecrest Keep", "Cove Watch", "Atoll Redoubt"],
  iron_bastion: ["Iron Bastion", "Crow's Nest Citadel", "Blackflag Redoubt", "Dreadnought Hold"],
};

const ISLE_NAMES: Record<BiomeId, string[]> = {
  sunlit_shoals: ["Pearlwake Cay", "Tideglass Sandbar", "Gullsong Shoal", "Amberdrift"],
  redwake_archipelago: ["Stackwater Isle", "Redwake Cay", "Archrock", "Keelgrave"],
  emerald_atolls: ["Moonfoam Atoll", "Kingfisher Cay", "Lagoonlace", "Pinewake"],
  iron_bastion: ["Ironwake Isle", "Bastion Rock", "Citadel Cay", "Stormkeel"],
};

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

function starsFor(dist: number): FortStars {
  return biomeAt(dist, 0).stars;
}

function vaultFor(stars: FortStars): number {
  if (stars === 3) return 950;
  if (stars === 2) return 420;
  return 180;
}

export function starterFort(seed: number): FortProp {
  const rng = mulberry32(mixSeed(seed, 0xa11ce));
  const ang = rng() * Math.PI * 2;
  const rad = 318;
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

function islandRadius(biome: BiomeId, silhouette: IslandProp["silhouette"], rng: () => number): number {
  if (silhouette === "sandbar") return 10 + rng() * 5;
  if (silhouette === "ring" || silhouette === "crescent") return 18 + rng() * 8;
  if (silhouette === "citadel") return 20 + rng() * 6;
  if (biome === "iron_bastion") return 17 + rng() * 7;
  return 14 + rng() * 8;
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
  const centerBiome = biomeAt(center.x, center.y);
  if (!inHarborSafeZone(center.x, center.y, 18)) {
    loot.push({
      id: `loot:${cx}:${cy}:core`,
      x: center.x,
      y: center.y,
      gold: centerBiome.id === "iron_bastion" ? 48 + Math.floor(rng() * 28) : 18 + Math.floor(rng() * 16),
      kind: rng() < 0.5 ? "barrel" : "crate",
    });
  }
  const extraLoot = centerBiome.id === "emerald_atolls" || centerBiome.id === "redwake_archipelago" ? 3 : 2;
  for (let i = 0; i < extraLoot; i += 1) {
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

  const isleChance =
    centerBiome.id === "sunlit_shoals" ? 0.5 : centerBiome.id === "emerald_atolls" ? 0.62 : 0.46;
  if (rng() < isleChance) {
    const p = place(28);
    if (!inHarborSafeZone(p.x, p.y, 50)) {
      const biome = biomeAt(p.x, p.y);
      const silhouette = silhouetteFor(biome.id, rng());
      const reef = silhouette === "sandbar" || silhouette === "stack";
      islands.push({
        id: `isle:${cx}:${cy}`,
        name: ISLE_NAMES[biome.id][Math.floor(rng() * ISLE_NAMES[biome.id].length)] ?? "Sunken Reef",
        x: p.x,
        y: p.y,
        radius: islandRadius(biome.id, silhouette, rng),
        kind: reef ? "reef" : "isle",
        biome: biome.id,
        silhouette,
        hillScale: 0.72 + rng() * 0.7,
      });
    }
  }

  const fortRoll = (hashChunk(cx, cy) >>> 0) % (centerBiome.id === "sunlit_shoals" ? 7 : 5);
  if (fortRoll === 0) {
    const p = place(34);
    const dist = Math.hypot(p.x, p.y);
    if (dist > 150) {
      const biome = biomeAt(p.x, p.y);
      const stars = starsFor(dist);
      forts.push({
        id: `fort:${cx}:${cy}`,
        name: FORT_NAMES[biome.id][Math.floor(rng() * FORT_NAMES[biome.id].length)] ?? "Raid Fort",
        x: p.x,
        y: p.y,
        radius: 24 + stars * 3,
        stars,
        vaultGold: vaultFor(stars),
        hp: 4 + stars * 2,
        maxHp: 4 + stars * 2,
      });
    }
  }

  const npcChance =
    centerBiome.id === "sunlit_shoals" ? 0.28 : centerBiome.id === "iron_bastion" ? 0.7 : 0.58;
  if (rng() < npcChance) {
    const p = place(20);
    if (!inHarborSafeZone(p.x, p.y, 40)) {
      const biome = biomeAt(p.x, p.y);
      npcs.push({
        id: `npc:${cx}:${cy}`,
        kind: "raider",
        x: p.x,
        y: p.y,
        heading: rng() * Math.PI * 2,
        hp: biome.id === "iron_bastion" ? 5 : biome.id === "emerald_atolls" ? 2 : 3,
        gold: biome.id === "iron_bastion" ? 90 + Math.floor(rng() * 40) : 40 + Math.floor(rng() * 50),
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

export function chunkHasEmptyRowboat(chunk: ChunkData): boolean {
  return chunk.npcs.some((npc) => npc.kind !== "raider");
}

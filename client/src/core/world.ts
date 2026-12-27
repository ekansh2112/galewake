import { HOME_PORT_RADIUS, WORLD_RADIUS, ZONE_BOUNDS } from "./constants";
import { mixSeed, mulberry32, randInt, randRange } from "./rng";
import { seasonFromDate, type SeasonInfo } from "./season";
import type {
  Biome,
  CutterPatrol,
  Geyser,
  Gyre,
  Island,
  Shoal,
  Squall,
  WindRibbon,
  World,
  ZoneId,
  Vec2,
} from "./types";
import { dist, zoneAt } from "./zones";

const ISLAND_NAMES: Record<Biome, string[]> = {
  coral_atoll: [
    "Tideglass Atoll",
    "Pearlwake Cay",
    "Sunlace Sandbar",
    "Gullsong Isle",
    "Lumen Shoal",
    "Amberdrift Atoll",
    "Sailflower Cay",
    "Brightreef Isle",
    "Moonfoam Atoll",
    "Tradewind Cay",
    "Coralbell Isle",
    "Lagoonlace Atoll",
    "Honeywake Cay",
    "Skylark Sandbar",
    "Driftpetal Isle",
    "Saltbloom Atoll",
    "Kingfisher Cay",
  ],
  brass_observatory: [
    "Sunspire Observatory",
    "Astrolabe Watch",
    "Brasswake Dome",
    "Meridian Spire",
    "Goldglass Observatory",
    "Compass Crown",
    "Helios Gallery",
    "Lantern Meridian",
  ],
  obsidian_caldera: [
    "Cinder Caldera",
    "Emberglass Crater",
    "Nightkiln Isle",
    "Basalt Crown",
    "Forgefire Caldera",
    "Ashenmere Crater",
    "Magmawake Isle",
    "Obsidian Hearth",
    "Coalstar Basin",
    "Pyrecrest Caldera",
    "Smolderkeel Crater",
  ],
  glacier_spire: [
    "Frostcrest Spire",
    "Icewake Needle",
    "Paleharbor Spire",
    "Rimeglass Crown",
    "Winterkeel Spire",
    "Snowtide Needle",
    "Aurora Mast",
    "Hailbright Spire",
  ],
};

const LORE: Record<Biome, string[]> = {
  coral_atoll: [
    "Warm shallows hide spice crates beneath leaning palms and a ring of living coral.",
    "Gulls nest on the sandbar, and the tide leaves bright shells around a forgotten chest.",
  ],
  brass_observatory: [
    "Its golden astrolabe still spins with every tradewind shift, pointing bold captains toward the Corsair Reach.",
    "Sun-bleached stone keeps a quiet watch, and the dome still ticks when the wind turns.",
  ],
  obsidian_caldera: [
    "Black glass cliffs cup a glowing pool. Only a narrow channel lets a careful cutter inside.",
    "Heat shimmers over the crater, and old brass fittings gleam beside a heavy vault.",
  ],
  glacier_spire: [
    "Pale ice spears pin a merchant wreck in place. Crown Relics wait in the frozen hold.",
    "Cold spray hangs in the air, and the spire rings like a bell when squalls pass.",
  ],
};

const BIOME_BY_ZONE: Record<ZoneId, Biome[]> = {
  1: ["coral_atoll", "coral_atoll", "coral_atoll"],
  2: ["coral_atoll", "brass_observatory", "coral_atoll"],
  3: ["obsidian_caldera", "brass_observatory", "obsidian_caldera"],
  4: ["glacier_spire", "obsidian_caldera", "glacier_spire"],
};

const ISLAND_COUNTS: Record<ZoneId, number> = { 1: 8, 2: 12, 3: 10, 4: 10 };
const SHOAL_COUNTS: Record<ZoneId, number> = { 1: 7, 2: 12, 3: 10, 4: 9 };
const GEYSER_COUNTS: Record<ZoneId, number> = { 1: 1, 2: 5, 3: 4, 4: 3 };
const GYRE_COUNTS: Record<ZoneId, number> = { 1: 0, 2: 1, 3: 4, 4: 3 };

function zoneRing(zone: ZoneId): { min: number; max: number } {
  const prev = zone === 1 ? HOME_PORT_RADIUS + 220 : ZONE_BOUNDS[(zone - 1) as ZoneId] + 80;
  const max = ZONE_BOUNDS[zone] - 90;
  return { min: prev, max };
}

function chestGold(zone: ZoneId, biome: Biome, rng: () => number): number {
  const base = { 1: 90, 2: 180, 3: 280, 4: 420 }[zone];
  const bonus = biome === "brass_observatory" ? 70 : biome === "glacier_spire" ? 120 : 0;
  return base + bonus + randInt(rng, 0, 40);
}

function islandRadius(biome: Biome): number {
  if (biome === "brass_observatory") return 78;
  if (biome === "obsidian_caldera") return 86;
  if (biome === "glacier_spire") return 80;
  return 72;
}

function placePoint(
  rng: () => number,
  zone: ZoneId,
  occupied: Vec2[],
  minDist: number,
): Vec2 | null {
  const ring = zoneRing(zone);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const ang = rng() * Math.PI * 2;
    const rad = randRange(rng, ring.min, ring.max);
    const p = { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad };
    if (occupied.every((o) => dist(o.x, o.y, p.x, p.y) >= minDist)) {
      return p;
    }
  }
  return null;
}

function makeRibbon(rng: () => number, zone: ZoneId, index: number): WindRibbon {
  const ring = zoneRing(zone);
  const startAng = rng() * Math.PI * 2;
  const sweep = randRange(rng, 0.7, 1.6) * (rng() < 0.5 ? 1 : -1);
  const points: Vec2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const ang = startAng + sweep * t;
    const rad = randRange(rng, ring.min, ring.max) * (0.92 + 0.08 * Math.sin(t * Math.PI));
    points.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
  }
  return {
    id: `ribbon:${zone}:${index}`,
    points,
    width: 46 + zone * 6,
    zone,
  };
}

export function generateWorld(seed: number, season: SeasonInfo = seasonFromDate()): World {
  const rng = mulberry32(mixSeed(seed, 0x51f15e));
  const islands: Island[] = [];
  const shoals: Shoal[] = [];
  const geysers: Geyser[] = [];
  const gyres: Gyre[] = [];
  const squalls: Squall[] = [];
  const cutters: CutterPatrol[] = [];
  const ribbons: WindRibbon[] = [];
  const occupied: Vec2[] = [{ x: 0, y: 0 }];

  const biomeCounts: Record<Biome, number> = {
    coral_atoll: 0,
    brass_observatory: 0,
    obsidian_caldera: 0,
    glacier_spire: 0,
  };

  ([1, 2, 3, 4] as ZoneId[]).forEach((zone) => {
    const count = ISLAND_COUNTS[zone];
    for (let i = 0; i < count; i += 1) {
      const biome = BIOME_BY_ZONE[zone][i % BIOME_BY_ZONE[zone].length] ?? "coral_atoll";
      const point = placePoint(rng, zone, occupied, 210);
      if (!point) continue;
      occupied.push(point);
      const loreList = LORE[biome];
      const biomeIndex = biomeCounts[biome];
      biomeCounts[biome] += 1;
      islands.push({
        id: `${biome}:${zone}:${i}`,
        name: poeticName(biome, biomeIndex, islands),
        biome,
        zone,
        x: point.x,
        y: point.y,
        radius: islandRadius(biome),
        chestGold: chestGold(zone, biome, rng),
        lore: loreList[i % loreList.length] ?? loreList[0] ?? "",
        landmarkIndex: i + 1,
        landmarkCount: count,
      });
    }

    for (let i = 0; i < SHOAL_COUNTS[zone]; i += 1) {
      const point = placePoint(rng, zone, occupied, 120);
      if (!point) continue;
      occupied.push(point);
      shoals.push({
        id: `shoal:${zone}:${i}`,
        x: point.x,
        y: point.y,
        radius: 28 + rng() * 16,
        zone,
      });
    }

    for (let i = 0; i < GEYSER_COUNTS[zone]; i += 1) {
      const point = placePoint(rng, zone, occupied, 140);
      if (!point) continue;
      occupied.push(point);
      geysers.push({
        id: `geyser:${zone}:${i}`,
        x: point.x,
        y: point.y,
        radius: 54,
        period: 3.4 + rng() * 1.8,
        phase: rng() * Math.PI * 2,
        zone,
      });
    }

    for (let i = 0; i < GYRE_COUNTS[zone]; i += 1) {
      const point = placePoint(rng, zone, occupied, 180);
      if (!point) continue;
      occupied.push(point);
      gyres.push({
        id: `gyre:${zone}:${i}`,
        x: point.x,
        y: point.y,
        radius: 90 + rng() * 30,
        zone,
      });
    }

    const ribbonCount = 3 + zone;
    for (let i = 0; i < ribbonCount; i += 1) {
      ribbons.push(makeRibbon(rng, zone, i));
    }
  });

  for (let i = 0; i < 4; i += 1) {
    const ang = rng() * Math.PI * 2;
    const rad = randRange(rng, ZONE_BOUNDS[2] + 80, ZONE_BOUNDS[3] - 80);
    squalls.push({
      id: `squall:${i}`,
      x: Math.cos(ang) * rad,
      y: Math.sin(ang) * rad,
      radius: 120 + rng() * 40,
      vx: randRange(rng, -28, 28),
      vy: randRange(rng, -28, 28),
      zone: 3,
    });
  }

  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + rng() * 0.4;
    const rad = randRange(rng, ZONE_BOUNDS[3] + 180, WORLD_RADIUS - 280);
    cutters.push({
      id: `cutter:${i}`,
      cx: Math.cos(ang) * rad,
      cy: Math.sin(ang) * rad,
      radius: 160 + rng() * 80,
      speed: 0.35 + rng() * 0.2,
      phase: rng() * Math.PI * 2,
      zone: 4,
    });
  }

  return {
    seed,
    seasonId: season.id,
    seasonName: season.name,
    voyageNumber: season.voyageNumber,
    homePort: { x: 0, y: 0 },
    islands,
    shoals,
    geysers,
    gyres,
    squalls,
    cutters,
    ribbons,
  };
}

function poeticName(biome: Biome, index: number, placed: Island[]): string {
  const pool = ISLAND_NAMES[biome];
  const used = new Set(placed.map((island) => island.name));
  for (let offset = 0; offset < pool.length; offset += 1) {
    const name = pool[(index + offset) % pool.length] ?? pool[0]!;
    if (!used.has(name)) return name;
  }
  const epithets = ["Haven", "Watch", "Landing", "Reach", "Rest", "Crown"];
  return `${pool[index % pool.length] ?? "Sunlit Isle"} ${epithets[index % epithets.length]}`;
}

export function worldFingerprint(world: World): string {
  const islandBits = world.islands
    .map((i) => `${i.id}:${i.x.toFixed(2)}:${i.y.toFixed(2)}:${i.chestGold}`)
    .join("|");
  return `${world.seed}:${world.islands.length}:${islandBits}`;
}

export function nearestIsland(world: World, x: number, y: number): Island | null {
  let best: Island | null = null;
  let bestD = Infinity;
  for (const island of world.islands) {
    const d = dist(x, y, island.x, island.y);
    if (d < bestD) {
      best = island;
      bestD = d;
    }
  }
  return best;
}

export function islandInReach(world: World, x: number, y: number, reach = 28): Island | null {
  for (const island of world.islands) {
    if (dist(x, y, island.x, island.y) <= island.radius + reach) return island;
  }
  return null;
}

export function zoneOfIsland(island: Island): ZoneId {
  return zoneAt(island.x, island.y);
}

import type { BiomeId, IslandId } from "./types";
import { ISLANDS } from "./worldData";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HazardKind = "lava" | "shards" | "mud";
export type SigilSource = "favour" | "garrison" | "hidden";

export interface GuardPost {
  /** Patrol route: the marine walks between a and b. */
  a: { x: number; y: number };
  b: { x: number; y: number };
  /** Garrison posts are always manned; the rest fill up as Heat rises. */
  garrison: boolean;
}

export interface Favour {
  npcName: string;
  sprite: { sheet: "tiny_dungeon" | "px"; frame: number | string };
  itemName: string;
  itemFrame: number;
  ask: string;
  thanks: string;
}

export interface IslandLayout {
  islandId: IslandId;
  mapWidth: number;
  mapHeight: number;
  spawn: { x: number; y: number };
  ship: { x: number; y: number };
  water: Rect;
  land: Rect;
  pier: Rect;
  /** Everything solid. */
  colliders: Rect[];
  /** Solid things marines can't see through (houses, walls). */
  sightBlockers: Rect[];
  houses: Array<{ x: number; y: number; redRoof: boolean }>;
  trees: Array<{ x: number; y: number }>;
  bushes: Array<{ x: number; y: number }>;
  fences: Rect[];
  walls: Rect[];
  paths: Rect[];
  campProps: Rect[];
  npc: { x: number; y: number };
  favourNpc: { x: number; y: number };
  favour: Favour;
  favourItem: { x: number; y: number };
  extraNpcs: Array<{ x: number; y: number; name: string; sprite: string; rumor: string }>;
  chests: Array<{ x: number; y: number }>;
  sigils: Array<{ x: number; y: number; source: Exclude<SigilSource, "favour"> }>;
  guardPosts: GuardPost[];
  reinforceFrom: { x: number; y: number };
  garrison: Rect;
  hazards: Array<Rect & { kind: HazardKind }>;
  /** Centre of the gap in the boss compound's south wall; solid until the gate opens. */
  bossGate: { x: number; y: number };
  gateCollider: Rect;
  compound: Rect;
  /** Arena door inside the compound: the fight starts here. */
  bossDoor: { x: number; y: number };
  ambush: Array<{ x: number; y: number }>;
  /** Rope ferry beside the boss door: a quick way back to the pier. */
  ferry: { x: number; y: number };
}

const SHORE_X = 200;
const WALL = 48;
const HOUSE_W = 192;
const HOUSE_H = 192;

/** Map size grows with tier: tier 1 is 2.5 x 2.5 screens, tier 3 about 3.5 x 3.5. */
const SIZE_BY_TIER: Record<number, { w: number; h: number }> = {
  1: { w: 3200, h: 1800 },
  2: { w: 3840, h: 2160 },
  3: { w: 4480, h: 2520 },
};

const HAZARD_BY_BIOME: Partial<Record<BiomeId, HazardKind>> = {
  "cinder-volcanic": "lava",
  "glass-reef": "shards",
  "mire-mangrove": "mud",
};

const FAVOURS: Record<IslandId, Favour> = {
  "lantern-quay": {
    npcName: "Netmender Cal",
    sprite: { sheet: "px", frame: "px_npc_fisher" },
    itemName: "tackle box",
    itemFrame: 107,
    ask: "My tackle box washed into the north woods in the squall. Bring it back and I'll trust you with the Reeve's sigil.",
    thanks: "That's my box! Here, the harbor folk kept this sigil hidden from the Reeve.",
  },
  "cinder-shoals": {
    npcName: "Ash-runner Tova",
    sprite: { sheet: "tiny_dungeon", frame: 88 },
    itemName: "kiln tongs",
    itemFrame: 115,
    ask: "I dropped my kiln tongs out past the lava shelves. No tongs, no wages. Fetch them?",
    thanks: "You walked the shelves for these? Take the crew's sigil. The Colossus fears it.",
  },
  bellmarket: {
    npcName: "Bellboy Pim",
    sprite: { sheet: "tiny_dungeon", frame: 86 },
    itemName: "bell clapper",
    itemFrame: 128,
    ask: "Someone stole the little bell's clapper and ran north. Find it before the auction?",
    thanks: "It rings again! The Bellwarden's sigil was tied to it. Yours now.",
  },
  glassreef: {
    npcName: "Diver Juno",
    sprite: { sheet: "tiny_dungeon", frame: 99 },
    itemName: "diving bucket",
    itemFrame: 104,
    ask: "The glass shallows took my diving bucket. Mind the shards if you go looking.",
    thanks: "Not a scratch on it. Divers found this sigil under the reef. Take it.",
  },
  "mirelight-mangrove": {
    npcName: "Lamplighter Obi",
    sprite: { sheet: "tiny_dungeon", frame: 87 },
    itemName: "fungus jar",
    itemFrame: 131,
    ask: "My jar of lantern-fungus sank in the mud flats. The village goes dark without it.",
    thanks: "Light for a month! The Cantor's sigil was sealed in the jar's lid. Here.",
  },
  "iron-spire": {
    npcName: "Turncoat Brae",
    sprite: { sheet: "tiny_dungeon", frame: 97 },
    itemName: "cell key",
    itemFrame: 117,
    ask: "They threw my cell key into the scrub before I escaped. Bring it and I'll give you the Admiral's sigil.",
    thanks: "Now the others can get out too. The Admiral's sigil, as promised.",
  },
};

/** Small deterministic RNG so every island's scatter is the same on every visit. */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(islandId: IslandId): number {
  let h = 2166136261;
  for (const ch of islandId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Walls along the four sides of a rect, leaving a gap of gapW in the south wall at gapX. */
function wallRing(r: Rect, gapX: number, gapW: number): Rect[] {
  return [
    { x: r.x, y: r.y, w: r.w, h: WALL },
    { x: r.x, y: r.y, w: WALL, h: r.h },
    { x: r.x + r.w - WALL, y: r.y, w: WALL, h: r.h },
    { x: r.x, y: r.y + r.h - WALL, w: gapX - r.x, h: WALL },
    { x: gapX + gapW, y: r.y + r.h - WALL, w: r.x + r.w - gapX - gapW, h: WALL },
  ];
}

/** Fences on all sides of a rect, leaving a gap of gapH in the west side at gapY. */
function fenceRing(r: Rect, gapY: number, gapH: number): Rect[] {
  const t = 24;
  return [
    { x: r.x, y: r.y, w: r.w, h: t },
    { x: r.x, y: r.y + r.h - t, w: r.w, h: t },
    { x: r.x + r.w - t, y: r.y, w: t, h: r.h },
    { x: r.x, y: r.y, w: t, h: gapY - r.y },
    { x: r.x, y: gapY + gapH, w: t, h: r.y + r.h - gapY - gapH },
  ];
}

function overlapsAny(rect: Rect, others: Rect[], pad: number): boolean {
  return others.some(
    (o) => rect.x < o.x + o.w + pad && rect.x + rect.w + pad > o.x && rect.y < o.y + o.h + pad && rect.y + rect.h + pad > o.y,
  );
}

function buildLayout(islandId: IslandId): IslandLayout {
  const island = ISLANDS.find((entry) => entry.id === islandId);
  if (!island) throw new Error(`Unknown island ${islandId}`);
  const { w: W, h: H } = SIZE_BY_TIER[island.tier] ?? SIZE_BY_TIER[1]!;
  const rand = rng(seedFor(islandId));
  const px = (f: number) => Math.round(W * f);
  const py = (f: number) => Math.round(H * f);

  // Landing in the south-west, town east of it, wilds to the north, the Armada garrison
  // to the south-east, and the walled boss compound in the north-east.
  const pierY = py(0.74);
  const pier: Rect = { x: 148, y: pierY - 39, w: 204, h: 78 };
  const ship = { x: 74, y: pierY };
  const spawn = { x: 392, y: pierY + 120 };

  const mainY = pierY; // the road east from the pier
  const roadX = px(0.6); // the road north toward the boss gate
  const compound: Rect = { x: px(0.7), y: 64, w: W - px(0.7) - 64, h: py(0.42) - 64 };
  const gateW = 144;
  const gateX = Math.round(compound.x + compound.w * 0.35);
  const garrison: Rect = { x: px(0.68), y: py(0.56), w: px(0.24), h: py(0.34) };
  const garrisonGapY = garrison.y + 40;
  const northY = py(0.5);

  const paths: Rect[] = [
    { x: SHORE_X + 40, y: mainY - 24, w: roadX - SHORE_X - 40 + 48, h: 48 },
    { x: roadX, y: northY - 24, w: 48, h: mainY - northY + 48 },
    { x: roadX, y: northY - 24, w: gateX + gateW / 2 - roadX + 24, h: 48 },
    { x: gateX + gateW / 2 - 24, y: compound.y + compound.h, w: 48, h: northY - compound.y - compound.h },
    { x: roadX, y: garrisonGapY + 46, w: garrison.x - roadX + 40, h: 48 },
    // Inside the compound: from the gate up to the boss's door.
    { x: gateX + gateW / 2 - 24, y: compound.y + WALL + 100, w: 48, h: compound.h - WALL * 2 - 100 },
  ];

  const walls = wallRing(compound, gateX, gateW);
  const gateCollider: Rect = { x: gateX, y: compound.y + compound.h - WALL, w: gateW, h: WALL };
  const fences = fenceRing(garrison, garrisonGapY, 140);

  // Town: houses north and south of the main road.
  const houseCount = island.biome === "bell-market" ? 5 : island.biome === "iron-citadel" ? 3 : 4;
  const houses: IslandLayout["houses"] = [];
  for (let i = 0; i < houseCount; i += 1) {
    const north = i % 2 === 0;
    const col = Math.floor(i / 2);
    houses.push({
      x: px(0.17) + col * 320 + (north ? 0 : 150),
      y: north ? mainY - 90 - HOUSE_H : mainY + 90,
      redRoof: island.biome !== "iron-citadel" && i % 3 !== 1,
    });
  }
  const houseRects = houses.map((h) => ({ x: h.x - 8, y: h.y - 8, w: HOUSE_W + 16, h: HOUSE_H + 8 }));

  const npc = { x: px(0.17) + 250, y: mainY + 60 };
  const favourNpc = { x: px(0.17) + 400, y: mainY - 60 };
  const reinforceFrom = { x: garrison.x + 70, y: garrisonGapY + 70 };

  // Things the scatter must keep clear of.
  const keepClear: Rect[] = [
    ...paths,
    ...houseRects,
    { x: garrison.x - 60, y: garrison.y - 60, w: garrison.w + 120, h: garrison.h + 120 },
    { x: compound.x - 60, y: compound.y, w: compound.w + 60, h: compound.h + 60 },
    { x: 0, y: pierY - 180, w: px(0.17) + 80, h: 360 },
    { x: npc.x - 60, y: npc.y - 60, w: 120, h: 120 },
    { x: favourNpc.x - 60, y: favourNpc.y - 60, w: 120, h: 120 },
  ];

  // Wilds: the northern band west of the compound.
  const wilds: Rect = { x: SHORE_X + 120, y: 100, w: compound.x - SHORE_X - 260, h: northY - 240 };
  const hazardKind = HAZARD_BY_BIOME[island.biome];
  const hazards: IslandLayout["hazards"] = [];
  if (hazardKind) {
    const count = 5 + island.tier;
    for (let tries = 0; hazards.length < count && tries < 400; tries += 1) {
      const horizontal = rand() < 0.5;
      const rect = {
        x: Math.round(wilds.x + rand() * (wilds.w - 220)),
        y: Math.round(wilds.y + rand() * (wilds.h - 150)),
        w: horizontal ? 192 : 48,
        h: horizontal ? 48 : 144,
        kind: hazardKind,
      };
      if (!overlapsAny(rect, [...keepClear, ...hazards], 80)) hazards.push(rect);
    }
  }

  // The hidden sigil sits in a ring of trees with one way in, facing the road.
  const hiddenSigil = {
    x: Math.round(wilds.x + wilds.w * (0.55 + rand() * 0.3)),
    y: Math.round(wilds.y + 150 + rand() * Math.max(1, wilds.h - 300)),
  };
  const trees: IslandLayout["trees"] = [];
  const ringR = 150;
  for (let i = 0; i < 12; i += 1) {
    if (i === 2) continue; // the gap, toward the south-east
    const a = (i / 12) * Math.PI * 2;
    trees.push({ x: Math.round(hiddenSigil.x + Math.cos(a) * ringR), y: Math.round(hiddenSigil.y + Math.sin(a) * ringR * 0.8) });
  }
  keepClear.push({ x: hiddenSigil.x - ringR - 50, y: hiddenSigil.y - ringR, w: ringR * 2 + 100, h: ringR * 2 });
  keepClear.push(...hazards);

  const free = (x: number, y: number, size: number) => !overlapsAny({ x: x - size / 2, y: y - size / 2, w: size, h: size }, keepClear, 0);
  const treeTarget = 40 + island.tier * 12;
  for (let tries = 0; trees.length < treeTarget && tries < 3000; tries += 1) {
    // Most trees in the wilds; the rest along the south shore.
    const inWilds = rand() < 0.75;
    const x = inWilds ? wilds.x + rand() * wilds.w : SHORE_X + 160 + rand() * (garrison.x - SHORE_X - 260);
    const y = inWilds ? wilds.y + rand() * wilds.h : py(0.9) + rand() * (H - py(0.9) - 50);
    if (free(x, y, 70) && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < 96)) trees.push({ x: Math.round(x), y: Math.round(y) });
  }
  const treeRects = trees.map((t) => ({ x: t.x - 18, y: t.y - 10, w: 36, h: 42 }));
  keepClear.push(...treeRects);

  const bushes: IslandLayout["bushes"] = [];
  for (let tries = 0; bushes.length < 20 + island.tier * 5 && tries < 1500; tries += 1) {
    const x = SHORE_X + 100 + rand() * (W - SHORE_X - 200);
    const y = 80 + rand() * (H - 160);
    if (free(x, y, 50)) bushes.push({ x: Math.round(x), y: Math.round(y) });
  }

  // Loot: one chest in town, the rest out in the wilds.
  const chests: IslandLayout["chests"] = [{ x: npc.x + 190, y: mainY + 150 }];
  for (let tries = 0; chests.length < 5 + island.tier && tries < 1500; tries += 1) {
    const x = wilds.x + 40 + rand() * (wilds.w - 80);
    const y = wilds.y + 40 + rand() * (wilds.h - 60);
    if (free(x, y, 70) && !chests.some((c) => Math.hypot(c.x - x, c.y - y) < 280)) chests.push({ x: Math.round(x), y: Math.round(y) });
  }
  let favourItem = { x: wilds.x + 60, y: wilds.y + 60 };
  for (let tries = 0; tries < 800; tries += 1) {
    const x = wilds.x + 40 + rand() * wilds.w * 0.4;
    const y = wilds.y + 40 + rand() * (wilds.h - 80);
    if (free(x, y, 70) && !chests.some((c) => Math.hypot(c.x - x, c.y - y) < 160)) {
      favourItem = { x: Math.round(x), y: Math.round(y) };
      break;
    }
  }

  const gx = garrison.x;
  const gy = garrison.y;
  const sigils: IslandLayout["sigils"] = [
    { x: gx + garrison.w - 90, y: gy + garrison.h - 90, source: "garrison" },
    { ...hiddenSigil, source: "hidden" },
  ];

  // Marines: garrison posts walk the camp and the gate; patrol posts cover roads and wilds.
  const gateFront = compound.y + compound.h + 70;
  const guardPosts: GuardPost[] = [
    { a: { x: gx + 100, y: gy + 130 }, b: { x: gx + garrison.w - 100, y: gy + 130 }, garrison: true },
    { a: { x: gx + garrison.w - 170, y: gy + 100 }, b: { x: gx + garrison.w - 170, y: gy + garrison.h - 100 }, garrison: true },
    { a: { x: gateX - 110, y: gateFront }, b: { x: gateX + gateW + 110, y: gateFront }, garrison: true },
    { a: { x: gx + 110, y: gy + garrison.h - 110 }, b: { x: gx + garrison.w * 0.5, y: gy + garrison.h - 110 }, garrison: true },
    { a: { x: gx - 60, y: garrisonGapY - 20 }, b: { x: gx - 60, y: garrisonGapY + 200 }, garrison: true },
    { a: { x: roadX + 24, y: northY + 60 }, b: { x: roadX + 24, y: mainY - 70 }, garrison: false },
    { a: { x: px(0.2), y: mainY + 40 }, b: { x: px(0.48), y: mainY + 40 }, garrison: false },
    { a: { x: wilds.x + wilds.w * 0.15, y: northY - 60 }, b: { x: wilds.x + wilds.w * 0.85, y: northY - 60 }, garrison: false },
    { a: { x: px(0.36), y: py(0.86) }, b: { x: px(0.56), y: py(0.86) }, garrison: false },
  ];

  const bossDoor = { x: gateX + gateW / 2, y: compound.y + WALL + 80 };
  const ambush = [
    { x: Math.round(compound.x + compound.w * 0.2), y: Math.round(compound.y + compound.h * 0.6) },
    { x: Math.round(compound.x + compound.w * 0.8), y: Math.round(compound.y + compound.h * 0.6) },
  ];
  const ferry = { x: bossDoor.x + 190, y: bossDoor.y + 30 };

  // Garrison props block movement but not sight (marines see over barrels).
  const campProps: Rect[] = [
    { x: Math.round(gx + garrison.w * 0.36), y: Math.round(gy + garrison.h * 0.42), w: 56, h: 48 },
    { x: Math.round(gx + garrison.w * 0.58), y: Math.round(gy + garrison.h * 0.62), w: 56, h: 48 },
  ];

  const colliders: Rect[] = [...houseRects, ...treeRects, ...walls, ...fences, ...campProps];
  const sightBlockers: Rect[] = [...houseRects, ...walls];

  const extraNpcs: IslandLayout["extraNpcs"] =
    islandId === "lantern-quay"
      ? [
          {
            x: px(0.17) + 60,
            y: mainY + 330,
            name: "Old Wick",
            sprite: "px_npc_dockmother",
            rumor: "The Reeve's gate wants three Wake Sigils: one from a friend, one from his garrison, one the woods keep.",
          },
        ]
      : [];

  return {
    islandId,
    mapWidth: W,
    mapHeight: H,
    spawn,
    ship,
    water: { x: 0, y: 0, w: SHORE_X, h: H },
    land: { x: SHORE_X, y: 0, w: W - SHORE_X, h: H },
    pier,
    colliders,
    sightBlockers,
    houses,
    trees,
    bushes,
    fences,
    walls,
    paths,
    campProps,
    npc,
    favourNpc,
    favour: FAVOURS[islandId],
    favourItem,
    extraNpcs,
    chests,
    sigils,
    guardPosts,
    reinforceFrom,
    garrison,
    hazards,
    bossGate: { x: gateX + gateW / 2, y: compound.y + compound.h - WALL / 2 },
    gateCollider,
    compound,
    bossDoor,
    ambush,
    ferry,
  };
}

export const ISLAND_LAYOUTS: Record<IslandId, IslandLayout> = {
  "lantern-quay": buildLayout("lantern-quay"),
  "cinder-shoals": buildLayout("cinder-shoals"),
  bellmarket: buildLayout("bellmarket"),
  glassreef: buildLayout("glassreef"),
  "mirelight-mangrove": buildLayout("mirelight-mangrove"),
  "iron-spire": buildLayout("iron-spire"),
};

export function getIslandLayout(islandId: IslandId): IslandLayout {
  return ISLAND_LAYOUTS[islandId];
}

export function rectContains(rect: Rect, x: number, y: number, pad = 0): boolean {
  return x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function circleHitsRect(x: number, y: number, radius: number, rect: Rect): boolean {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

export function isOnPier(layout: IslandLayout, x: number, y: number): boolean {
  return rectContains(layout.pier, x, y);
}

export function isInWater(layout: IslandLayout, x: number, y: number): boolean {
  return x < layout.water.w && !isOnPier(layout, x, y);
}

/** gateOpen: the boss gate stops being solid once all three Wake Sigils are in. */
export function isWalkable(layout: IslandLayout, x: number, y: number, radius = 16, gateOpen = false): boolean {
  if (x < 28 || y < 36 || x > layout.mapWidth - 28 || y > layout.mapHeight - 32) return false;
  if (isInWater(layout, x, y)) return false;
  if (!gateOpen && circleHitsRect(x, y, radius, layout.gateCollider)) return false;
  return !layout.colliders.some((rect) => circleHitsRect(x, y, radius, rect));
}

/** How far a circle at (x, y) sits inside walls, water and the map edge (0 when free). */
export function penetration(layout: IslandLayout, x: number, y: number, radius = 16, gateOpen = false): number {
  let depth = 0;
  const rects = gateOpen ? layout.colliders : [...layout.colliders, layout.gateCollider];
  for (const rect of rects) {
    const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
    const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
    const d = Math.hypot(x - nearestX, y - nearestY);
    if (d < radius) depth += radius - d + (d === 0 ? radius : 0);
  }
  if (isInWater(layout, x, y)) depth += layout.water.w - x + radius;
  depth += Math.max(0, 28 - x) + Math.max(0, 36 - y);
  depth += Math.max(0, x - (layout.mapWidth - 28)) + Math.max(0, y - (layout.mapHeight - 32));
  return depth;
}

export function slideMove(
  layout: IslandLayout,
  x: number,
  y: number,
  nx: number,
  ny: number,
  radius = 16,
  gateOpen = false,
): { x: number; y: number } {
  // Already overlapping something (a teleport, a shove): let any step that goes less deep
  // through, so the captain can always walk back out instead of freezing in place.
  if (!isWalkable(layout, x, y, radius, gateOpen)) {
    if (isWalkable(layout, nx, ny, radius, gateOpen)) return { x: nx, y: ny };
    return penetration(layout, nx, ny, radius, gateOpen) < penetration(layout, x, y, radius, gateOpen)
      ? { x: nx, y: ny }
      : { x, y };
  }
  if (isWalkable(layout, nx, ny, radius, gateOpen)) {
    return { x: nx, y: ny };
  }
  if (isWalkable(layout, nx, y, radius, gateOpen)) {
    return { x: nx, y };
  }
  if (isWalkable(layout, x, ny, radius, gateOpen)) {
    return { x, y: ny };
  }
  return { x, y };
}

/** Does the segment from a to b cross the rect? (Liang-Barsky clip.) */
export function segmentHitsRect(ax: number, ay: number, bx: number, by: number, r: Rect): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const edges: Array<[number, number]> = [
    [-dx, ax - r.x],
    [dx, r.x + r.w - ax],
    [-dy, ay - r.y],
    [dy, r.y + r.h - ay],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** Can someone at a see b? Houses and walls block sight; trees and barrels don't. */
export function lineOfSight(layout: IslandLayout, ax: number, ay: number, bx: number, by: number): boolean {
  return !layout.sightBlockers.some((rect) => segmentHitsRect(ax, ay, bx, by, rect));
}

export function shipRect(layout: IslandLayout): Rect {
  return { x: layout.ship.x - 42, y: layout.ship.y - 28, w: 84, h: 56 };
}

/**
 * Flood-fills the walkable map from the spawn on a grid of `cell` px and returns a test
 * for "can the captain get within reach of this point?" (used to check every NPC, chest
 * and sigil can be walked to).
 */
export function reachableFrom(layout: IslandLayout, gateOpen: boolean, cell = 24): (x: number, y: number) => boolean {
  const cols = Math.ceil(layout.mapWidth / cell);
  const rows = Math.ceil(layout.mapHeight / cell);
  const seen = new Uint8Array(cols * rows);
  const startIdx = Math.floor(layout.spawn.y / cell) * cols + Math.floor(layout.spawn.x / cell);
  const stack: number[] = [startIdx];
  seen[startIdx] = 1;
  while (stack.length > 0) {
    const idx = stack.pop()!;
    const cx = idx % cols;
    const cy = Math.floor(idx / cols);
    for (const [ox, oy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + ox;
      const ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (seen[n]) continue;
      if (!isWalkable(layout, nx * cell + cell / 2, ny * cell + cell / 2, 14, gateOpen)) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return (x, y) => {
    // Reached if any cell within about 50 px (an interact radius) was reached.
    for (let oy = -2; oy <= 2; oy += 1) {
      for (let ox = -2; ox <= 2; ox += 1) {
        const cx = Math.floor(x / cell) + ox;
        const cy = Math.floor(y / cell) + oy;
        if (cx >= 0 && cy >= 0 && cx < cols && cy < rows && seen[cy * cols + cx]) return true;
      }
    }
    return false;
  };
}

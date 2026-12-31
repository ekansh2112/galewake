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

export type TrialKind = "beacons" | "altar" | "bells" | "tides" | "wisps" | "sabotage";
export type MonsterKind = "crab" | "slime" | "rat" | "shardcrab" | "bogling" | "hound";

/** One island's trial for its third Wake Sigil (saved as the "hidden" sigil). */
export interface Trial {
  kind: TrialKind;
  /** Beacons to light, bells to ring (in this order), vents, wisp homes or cannons to spike. */
  points: Array<{ x: number; y: number }>;
  /** Where the sigil appears once the trial is done (the altar, for the eruption). */
  target: { x: number; y: number };
  /** Glassreef: the tide flats, dry at low tide and deep at high tide. */
  flats: Rect[];
  title: string;
  hint: string;
}

/** Water (or lava) inside the island: creeks, canals, lagoons, a moat. Blocks walking, not sight. */
export interface Lake extends Rect {
  kind: "water" | "lava";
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
  /** Creeks, canals, lagoons and moats, with plank bridges where roads cross them. */
  lakes: Lake[];
  bridges: Rect[];
  campProps: Rect[];
  npc: { x: number; y: number };
  favourNpc: { x: number; y: number };
  favour: Favour;
  /** The favour item lies in the first monster den; it drops when the den is destroyed. */
  favourItem: { x: number; y: number };
  extraNpcs: Array<{ x: number; y: number; name: string; sprite: string; rumor: string }>;
  chests: Array<{ x: number; y: number }>;
  /** The garrison sigil sits in a strongbox (needs the lieutenant's key); the hidden one is the trial's prize. */
  sigils: Array<{ x: number; y: number; source: Exclude<SigilSource, "favour"> }>;
  guardPosts: GuardPost[];
  /** The garrison lieutenant walks this route and carries the strongbox key. */
  lieutenant: GuardPost;
  strongbox: { x: number; y: number };
  reinforceFrom: { x: number; y: number };
  garrison: Rect;
  hazards: Array<Rect & { kind: HazardKind }>;
  /** Monster dens in the wilds; the first one holds the favour item. */
  dens: Array<{ x: number; y: number }>;
  monster: MonsterKind;
  /** Wild ground where monsters roam. */
  wilds: Rect[];
  trial: Trial;
  /** Wanted posters by the pier: pay off the bounty here once the island is claimed. */
  noticeBoard: { x: number; y: number };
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

/** Map size grows with tier: tier 1 is 3.5 x 3.7 screens, tier 3 about 4.5 x 4.7. */
const SIZE_BY_TIER: Record<number, { w: number; h: number }> = {
  1: { w: 4480, h: 2640 },
  2: { w: 5120, h: 3000 },
  3: { w: 5760, h: 3360 },
};

const HAZARD_BY_BIOME: Partial<Record<BiomeId, HazardKind>> = {
  "cinder-volcanic": "lava",
  "glass-reef": "shards",
  "mire-mangrove": "mud",
};

/**
 * What makes each island its own place: where the pier, the garrison and the boss compound
 * sit, what water cuts through it, which monsters live in the wilds and which trial guards
 * the third sigil. Fractions are of the map's width and height.
 */
interface Blueprint {
  pierY: number;
  compound: "ne" | "n" | "e";
  garrison: { x: number; y: number; w: number; h: number };
  roadX: number;
  /** A creek or lava river running north to south at this x (fraction), with bridges on the roads. */
  riverX?: number;
  riverKind?: "water" | "lava";
  /** Canals running west to east at these y fractions (Bellmarket). */
  canals?: number[];
  /** Ponds and lagoons scattered in the wilds. */
  ponds: number;
  moat?: boolean;
  monster: MonsterKind;
  trial: TrialKind;
  houses: number;
}

const BLUEPRINTS: Record<IslandId, Blueprint> = {
  "lantern-quay": {
    pierY: 0.72, compound: "ne", garrison: { x: 0.66, y: 0.58, w: 0.22, h: 0.3 }, roadX: 0.58,
    riverX: 0.4, riverKind: "water", ponds: 2, monster: "crab", trial: "beacons", houses: 5,
  },
  "cinder-shoals": {
    pierY: 0.58, compound: "n", garrison: { x: 0.7, y: 0.6, w: 0.22, h: 0.3 }, roadX: 0.36,
    riverX: 0.56, riverKind: "lava", ponds: 0, monster: "slime", trial: "altar", houses: 4,
  },
  bellmarket: {
    pierY: 0.66, compound: "e", garrison: { x: 0.42, y: 0.08, w: 0.2, h: 0.26 }, roadX: 0.66,
    canals: [0.4], ponds: 1, monster: "rat", trial: "bells", houses: 8,
  },
  glassreef: {
    pierY: 0.4, compound: "ne", garrison: { x: 0.36, y: 0.66, w: 0.2, h: 0.26 }, roadX: 0.62,
    ponds: 4, monster: "shardcrab", trial: "tides", houses: 4,
  },
  "mirelight-mangrove": {
    pierY: 0.78, compound: "n", garrison: { x: 0.72, y: 0.5, w: 0.2, h: 0.3 }, roadX: 0.3,
    riverX: 0.62, riverKind: "water", ponds: 6, monster: "bogling", trial: "wisps", houses: 4,
  },
  "iron-spire": {
    pierY: 0.7, compound: "ne", garrison: { x: 0.62, y: 0.6, w: 0.24, h: 0.3 }, roadX: 0.5,
    moat: true, ponds: 0, monster: "hound", trial: "sabotage", houses: 3,
  },
};

const TRIAL_TEXT: Record<TrialKind, { title: string; hint: string }> = {
  beacons: { title: "LIGHT THE BEACONS", hint: "Three storm beacons stand dark around the quay. Light them all and the lighthouse will show where the woods hid the sigil. Tide crabs hate the light." },
  altar: { title: "WAKE THE CALDERA", hint: "Make an offering at the cinder altar, then live through the eruption. The vents crack red just before they blow." },
  bells: { title: "RING THE OLD BELLS", hint: "The market bells must ring as the sun travels: east bell, south bell, west bell, then north. Ring one wrong and the rats come running." },
  tides: { title: "BEAT THE TIDE", hint: "The sigil sits on the far sandbar. Cross the flats at low tide; when the water rises, the reef takes its toll." },
  wisps: { title: "CATCH THE WISPS", hint: "Three lantern-wisps stole the Cantor's seal. They flee from footsteps; corner them against the water to catch them." },
  sabotage: { title: "SPIKE THE GUNS", hint: "Spike the citadel's three shore cannons without being seen. Stand still at each gun until it's done. With the guns silent, the vault opens." },
};

const LORE: Record<IslandId, string[]> = {
  "lantern-quay": [
    "The Reeve's gate wants three Wake Sigils: one from a friend, one from his garrison strongbox, one the beacons point to.",
    "The garrison lieutenant keeps the strongbox key on his belt. Quick fingers behind his back, or a fight. Your choice.",
  ],
  "cinder-shoals": [
    "The vents by the altar blow in turns. Watch for the red cracks.",
    "Magma slimes nest in the ash burrows. Smash a burrow and the slimes stop coming.",
  ],
  bellmarket: [
    "East, south, west, north: that's how the old bells ring the sun across the sky.",
    "Market rats have grown fat and bold. Their warrens are out past the canal.",
  ],
  glassreef: [
    "Low tide never lasts. When the reef starts to hiss, get off the flats.",
    "Shard crabs sharpen their claws on the glass. Don't let them pin you on the sandbar.",
  ],
  "mirelight-mangrove": [
    "Wisps run from footsteps but they hate open water. Chase them toward the pools.",
    "Boglings crawl out of the mud mounds at dusk, and it's always dusk here.",
  ],
  "iron-spire": [
    "Spike a gun in a marine's sight and the whole citadel hears about it.",
    "Iron hounds guard the scrubland. They never tire, but they never leave their kennels for long.",
  ],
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

/** Fences on all sides of a rect, leaving a gap of gapH in the east side at gapY. */
function fenceRingEast(r: Rect, gapY: number, gapH: number): Rect[] {
  const t = 24;
  return [
    { x: r.x, y: r.y, w: r.w, h: t },
    { x: r.x, y: r.y + r.h - t, w: r.w, h: t },
    { x: r.x, y: r.y, w: t, h: r.h },
    { x: r.x + r.w - t, y: r.y, w: t, h: gapY - r.y },
    { x: r.x + r.w - t, y: gapY + gapH, w: t, h: r.y + r.h - gapY - gapH },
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
  const bp = BLUEPRINTS[islandId];
  const { w: W, h: H } = SIZE_BY_TIER[island.tier] ?? SIZE_BY_TIER[1]!;
  const rand = rng(seedFor(islandId));
  const px = (f: number) => Math.round(W * f);
  const py = (f: number) => Math.round(H * f);

  // The landing is always on the west shore (where the ship arrives); everything else moves.
  const pierY = py(bp.pierY);
  const pier: Rect = { x: 148, y: pierY - 39, w: 204, h: 78 };
  const ship = { x: 74, y: pierY };
  const spawn = { x: 392, y: pierY + 120 };
  const mainY = pierY;
  const roadX = px(bp.roadX);

  const compound: Rect =
    bp.compound === "ne"
      ? { x: px(0.72), y: 64, w: W - px(0.72) - 64, h: py(0.4) - 64 }
      : bp.compound === "n"
        ? { x: px(0.42), y: 64, w: px(0.3), h: py(0.34) - 64 }
        : { x: px(0.76), y: py(0.3), w: W - px(0.76) - 64, h: py(0.36) };
  const gateW = 144;
  const gateX = Math.round(compound.x + compound.w * 0.35);
  const gateMid = gateX + gateW / 2;
  const compoundBottom = compound.y + compound.h;
  const garrison: Rect = { x: px(bp.garrison.x), y: py(bp.garrison.y), w: px(bp.garrison.w), h: py(bp.garrison.h) };
  const garrisonGapY = garrison.y + 40;
  // The cross road runs east-west below the compound, joining the north road to the gate.
  const crossY = compoundBottom + Math.max(160, py(0.08));

  const vSeg = (x: number, y1: number, y2: number): Rect => ({ x: x - 24, y: Math.min(y1, y2) - 24, w: 48, h: Math.abs(y2 - y1) + 48 });
  const hSeg = (y: number, x1: number, x2: number): Rect => ({ x: Math.min(x1, x2) - 24, y: y - 24, w: Math.abs(x2 - x1) + 48, h: 48 });
  const paths: Rect[] = [
    hSeg(mainY, SHORE_X + 64, roadX),
    vSeg(roadX, mainY, crossY),
    hSeg(crossY, roadX, gateMid),
    vSeg(gateMid, compoundBottom, crossY),
    // Road from the north road to the garrison's west gate.
    hSeg(garrisonGapY + 70, roadX, garrison.x + 40),
    // Inside the compound: from the gate up to the boss's door.
    { x: gateMid - 24, y: compound.y + WALL + 100, w: 48, h: compound.h - WALL * 2 - 100 },
  ];
  if (garrison.x + 40 < roadX) {
    // Garrison west of the north road: come at it from its east side instead.
    paths[4] = hSeg(garrisonGapY + 70, garrison.x + garrison.w - 40, roadX);
  }
  // A garrison off to the side of the roads needs a short spur up or down to it.
  const garrisonRoadY = garrisonGapY + 70;
  const roadTop = Math.min(mainY, crossY);
  const roadBottom = Math.max(mainY, crossY);
  if (garrisonRoadY < roadTop || garrisonRoadY > roadBottom) {
    paths.push(vSeg(roadX, garrisonRoadY, garrisonRoadY < roadTop ? roadTop : roadBottom));
  }

  const walls = wallRing(compound, gateX, gateW);
  const gateCollider: Rect = { x: gateX, y: compound.y + compound.h - WALL, w: gateW, h: WALL };
  // The garrison fence opens toward the road it is joined by.
  const fences = garrison.x + 40 < roadX ? fenceRingEast(garrison, garrisonGapY, 140) : fenceRing(garrison, garrisonGapY, 140);

  // Town: houses north and south of the main road, two rows, close to the pier.
  const houses: IslandLayout["houses"] = [];
  const townX = 560;
  for (let i = 0; i < bp.houses; i += 1) {
    const north = i % 2 === 0;
    const col = Math.floor(i / 2);
    houses.push({
      x: townX + col * 330 + (north ? 0 : 150),
      y: north ? mainY - 90 - HOUSE_H : mainY + 90,
      redRoof: island.biome !== "iron-citadel" && i % 3 !== 1,
    });
  }
  const houseRects = houses.map((h) => ({ x: h.x - 8, y: h.y - 8, w: HOUSE_W + 16, h: HOUSE_H + 8 }));
  const townEnd = townX + Math.ceil(bp.houses / 2) * 330 + 200;

  const npc = { x: townX + 250, y: mainY + 60 };
  const favourNpc = { x: townX + 400, y: mainY - 60 };
  const noticeBoard = { x: 470, y: mainY - 110 };
  const reinforceFrom =
    garrison.x + 40 < roadX ? { x: garrison.x + garrison.w - 70, y: garrisonGapY + 70 } : { x: garrison.x + 70, y: garrisonGapY + 70 };

  // Things the scatter must keep clear of.
  const keepClear: Rect[] = [
    ...paths.map((p) => ({ x: p.x - 30, y: p.y - 30, w: p.w + 60, h: p.h + 60 })),
    ...houseRects,
    { x: garrison.x - 60, y: garrison.y - 60, w: garrison.w + 120, h: garrison.h + 120 },
    { x: compound.x - 60, y: compound.y - 20, w: compound.w + 120, h: compound.h + 80 },
    { x: 0, y: pierY - 200, w: townEnd, h: 400 },
    { x: npc.x - 60, y: npc.y - 60, w: 120, h: 120 },
    { x: favourNpc.x - 60, y: favourNpc.y - 60, w: 120, h: 120 },
    { x: noticeBoard.x - 50, y: noticeBoard.y - 50, w: 100, h: 100 },
  ];

  // Water inside the island. Roads cross it on plank bridges.
  const lakes: Lake[] = [];
  const bridges: Rect[] = [];
  const cutByRoads = (r: Rect, vertical: boolean): Rect[] => {
    // Split a strip wherever a road crosses it, leaving a bridge there.
    const crossings = paths
      .filter((p) => rectsOverlap(p, r))
      .map((p) => (vertical ? { a: p.y - 24, b: p.y + p.h + 24 } : { a: p.x - 24, b: p.x + p.w + 24 }))
      .sort((m, n) => m.a - n.a);
    const out: Rect[] = [];
    let at = vertical ? r.y : r.x;
    const end = vertical ? r.y + r.h : r.x + r.w;
    for (const c of crossings) {
      if (c.a > at) out.push(vertical ? { x: r.x, y: at, w: r.w, h: c.a - at } : { x: at, y: r.y, w: c.a - at, h: r.h });
      bridges.push(vertical ? { x: r.x, y: Math.max(at, c.a), w: r.w, h: c.b - Math.max(at, c.a) } : { x: Math.max(at, c.a), y: r.y, w: c.b - Math.max(at, c.a), h: r.h });
      at = Math.max(at, c.b);
    }
    if (at < end) out.push(vertical ? { x: r.x, y: at, w: r.w, h: end - at } : { x: at, y: r.y, w: end - at, h: r.h });
    return out;
  };
  const avoid = [
    { x: garrison.x - 80, y: garrison.y - 80, w: garrison.w + 160, h: garrison.h + 160 },
    { x: compound.x - 80, y: compound.y - 80, w: compound.w + 160, h: compound.h + 140 },
    ...houseRects.map((r) => ({ x: r.x - 40, y: r.y - 40, w: r.w + 80, h: r.h + 80 })),
    { x: 0, y: pierY - 120, w: 520, h: 240 },
  ];
  if (bp.riverX !== undefined) {
    const rx = px(bp.riverX);
    // The river runs the full height, stopping short of anything built; a ford in the far
    // north and south lets the wilds connect even away from the roads.
    const river: Rect = { x: rx - 48, y: 0, w: 96, h: H };
    for (const piece of cutByRoads(river, true)) {
      let segs = [piece];
      for (const a of avoid) {
        segs = segs.flatMap((seg) => {
          if (!rectsOverlap(seg, a)) return [seg];
          const top = { ...seg, h: Math.max(0, a.y - seg.y) };
          const bottom = { ...seg, y: a.y + a.h, h: Math.max(0, seg.y + seg.h - a.y - a.h) };
          return [top, bottom].filter((r) => r.h > 60);
        });
      }
      for (const seg of segs) lakes.push({ ...seg, kind: bp.riverKind ?? "water" });
    }
    // A plank bridge in the middle of the longest stretch, so the wilds aren't cut in two.
    const longest = [...lakes].sort((a, b) => b.h - a.h)[0];
    if (longest && longest.h > 500) {
      const by = Math.round(longest.y + longest.h / 2 - 72);
      const idx = lakes.indexOf(longest);
      lakes.splice(idx, 1, { ...longest, h: by - longest.y }, { ...longest, y: by + 144, h: longest.y + longest.h - by - 144 });
      bridges.push({ x: longest.x, y: by, w: longest.w, h: 144 });
    }
  }
  for (const cy of bp.canals ?? []) {
    const canal: Rect = { x: SHORE_X + 300, y: py(cy) - 40, w: px(0.62) - SHORE_X - 300, h: 80 };
    for (const piece of cutByRoads(canal, false)) {
      let segs = [piece];
      for (const a of avoid) {
        segs = segs.flatMap((seg) => {
          if (!rectsOverlap(seg, a)) return [seg];
          const left = { ...seg, w: Math.max(0, a.x - seg.x) };
          const right = { ...seg, x: a.x + a.w, w: Math.max(0, seg.x + seg.w - a.x - a.w) };
          return [left, right].filter((r) => r.w > 60);
        });
      }
      // Two footbridges along each long stretch.
      for (const seg of segs) {
        if (seg.w > 900) {
          const third = Math.round(seg.w / 3);
          lakes.push({ ...seg, w: third - 72, kind: "water" });
          bridges.push({ x: seg.x + third - 72, y: seg.y, w: 144, h: seg.h });
          lakes.push({ x: seg.x + third + 72, y: seg.y, w: seg.w - third - 72, h: seg.h, kind: "water" });
        } else lakes.push({ ...seg, kind: "water" });
      }
    }
  }
  if (bp.moat) {
    // A moat along the citadel's west and south walls, crossed at the gate.
    const m = 72;
    const west: Rect = { x: compound.x - 60 - m, y: compound.y, w: m, h: compound.h + 60 + m };
    const south: Rect = { x: compound.x - 60 - m, y: compoundBottom + 60, w: compound.w + 60 + m, h: m };
    lakes.push({ ...west, kind: "water" });
    for (const piece of cutByRoads(south, false)) lakes.push({ ...piece, kind: "water" });
  }
  keepClear.push(...lakes.map((l) => ({ x: l.x - 40, y: l.y - 40, w: l.w + 80, h: l.h + 80 })), ...bridges);

  // Wilds: north of the roads and west of the compound, and the far south beyond the town.
  const wilds: Rect[] = [];
  const northBand: Rect = { x: SHORE_X + 120, y: 100, w: Math.max(400, compound.x - SHORE_X - 260), h: Math.max(300, Math.min(mainY, crossY) - 260) };
  wilds.push(northBand);
  if (bp.compound !== "ne") wilds.push({ x: compound.x + compound.w + 80, y: 100, w: Math.max(0, W - compound.x - compound.w - 200), h: Math.max(300, py(0.5)) });
  if (H - mainY > 700) wilds.push({ x: SHORE_X + 120, y: mainY + 360, w: W - SHORE_X - 260, h: H - mainY - 420 });
  const usable = wilds.filter((r) => r.w > 300 && r.h > 260);
  const inWilds = (pad = 40) => {
    const total = usable.reduce((sum, r) => sum + r.w * r.h, 0);
    let pick = rand() * total;
    let area = usable[0]!;
    for (const r of usable) {
      pick -= r.w * r.h;
      if (pick <= 0) {
        area = r;
        break;
      }
    }
    return { x: Math.round(area.x + pad + rand() * (area.w - pad * 2)), y: Math.round(area.y + pad + rand() * (area.h - pad * 2)) };
  };

  // Ponds and lagoons.
  for (let i = 0, tries = 0; i < bp.ponds && tries < 300; tries += 1) {
    const at = inWilds(160);
    const pond: Lake = { x: at.x - 120, y: at.y - 72, w: 240 + Math.round(rand() * 2) * 48, h: 144, kind: "water" };
    if (overlapsAny(pond, keepClear, 80)) continue;
    lakes.push(pond);
    keepClear.push({ x: pond.x - 60, y: pond.y - 60, w: pond.w + 120, h: pond.h + 120 });
    i += 1;
  }

  const hazardKind = HAZARD_BY_BIOME[island.biome];
  const hazards: IslandLayout["hazards"] = [];
  if (hazardKind) {
    const count = 7 + island.tier * 2;
    for (let tries = 0; hazards.length < count && tries < 600; tries += 1) {
      const horizontal = rand() < 0.5;
      const at = inWilds(120);
      const rect = { x: at.x - 96, y: at.y - 72, w: horizontal ? 192 : 48, h: horizontal ? 48 : 144, kind: hazardKind };
      if (!overlapsAny(rect, [...keepClear, ...hazards], 80)) hazards.push(rect);
    }
  }
  keepClear.push(...hazards);

  const free = (x: number, y: number, size: number) => !overlapsAny({ x: x - size / 2, y: y - size / 2, w: size, h: size }, keepClear, 0);
  /** A free spot in the wilds at least `apart` from every spot in `others`. */
  const spot = (size: number, others: Array<{ x: number; y: number }>, apart: number) => {
    for (let tries = 0; tries < 1500; tries += 1) {
      const at = inWilds(80);
      if (free(at.x, at.y, size) && others.every((o) => Math.hypot(o.x - at.x, o.y - at.y) > apart)) return at;
    }
    for (let tries = 0; tries < 1500; tries += 1) {
      const at = inWilds(80);
      if (free(at.x, at.y, size)) return at;
    }
    return inWilds(80);
  };
  const claim = (at: { x: number; y: number }, size: number) => keepClear.push({ x: at.x - size / 2, y: at.y - size / 2, w: size, h: size });

  // Monster dens; the first holds the favour item.
  const dens: IslandLayout["dens"] = [];
  for (let i = 0; i < 3 + island.tier; i += 1) {
    const at = spot(170, [...dens, spawn], 700);
    dens.push(at);
    claim(at, 170);
  }
  const favourItem = { x: dens[0]!.x, y: dens[0]!.y + 60 };

  // The trial: its points spread out across the island.
  const trialPoints: Array<{ x: number; y: number }> = [];
  const pointCount = bp.trial === "bells" ? 4 : bp.trial === "altar" ? 6 : 3;
  let target = { x: 0, y: 0 };
  const flats: Rect[] = [];
  if (bp.trial === "bells") {
    // Four bells around the market square: east, south, west, north (the ringing order).
    const cx = townX + 330;
    const cy = mainY;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      let at = { x: cx + dx * 520, y: cy + dy * 420 + (dx !== 0 ? 140 : 0) };
      if (!free(at.x, at.y, 60)) at = spot(80, trialPoints, 300);
      trialPoints.push(at);
      claim(at, 90);
    }
    target = spot(120, [...trialPoints, ...dens], 300);
  } else if (bp.trial === "altar") {
    target = spot(240, [...dens, spawn], 600);
    claim(target, 120);
    for (let i = 0; i < pointCount; i += 1) {
      const a = (i / pointCount) * Math.PI * 2;
      trialPoints.push({ x: Math.round(target.x + Math.cos(a) * 200), y: Math.round(target.y + Math.sin(a) * 150) });
    }
    claim(target, 480);
  } else if (bp.trial === "tides") {
    // Flats fan out east of a lagoon in the south; the sandbar sigil is at their far end.
    const fy = Math.min(H - 420, mainY + 520);
    const fx = SHORE_X + 900;
    const fw = Math.min(W - fx - 300, 1500);
    flats.push({ x: fx, y: fy, w: fw, h: 260 });
    target = { x: fx + fw - 90, y: fy + 130 };
    for (let i = 0; i < 3; i += 1) trialPoints.push({ x: fx + 200 + i * Math.round(fw / 3), y: fy + 130 });
    keepClear.push({ x: fx - 60, y: fy - 60, w: fw + 120, h: 380 });
  } else {
    for (let i = 0; i < pointCount; i += 1) {
      const at = spot(110, [...trialPoints, ...dens, spawn], 800);
      trialPoints.push(at);
      claim(at, 110);
    }
    target =
      bp.trial === "beacons"
        ? { x: 300, y: mainY - 250 }
        : bp.trial === "sabotage"
          ? { x: garrison.x + garrison.w / 2, y: garrison.y - 120 }
          : spot(110, [...trialPoints, ...dens], 400);
    claim(target, 110);
  }
  const trial: Trial = { kind: bp.trial, points: trialPoints, target, flats, ...TRIAL_TEXT[bp.trial] };

  const trees: IslandLayout["trees"] = [];
  const treeTarget = 70 + island.tier * 20;
  for (let tries = 0; trees.length < treeTarget && tries < 5000; tries += 1) {
    // Most trees in the wilds; the rest along the far shore and between roads.
    const wild = rand() < 0.8;
    const at = wild ? inWilds(30) : { x: SHORE_X + 160 + rand() * (W - SHORE_X - 300), y: 80 + rand() * (H - 160) };
    if (free(at.x, at.y, 70) && !trees.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < 96)) trees.push({ x: Math.round(at.x), y: Math.round(at.y) });
  }
  const treeRects = trees.map((t) => ({ x: t.x - 18, y: t.y - 10, w: 36, h: 42 }));
  keepClear.push(...treeRects);

  const bushes: IslandLayout["bushes"] = [];
  for (let tries = 0; bushes.length < 34 + island.tier * 8 && tries < 2500; tries += 1) {
    const x = SHORE_X + 100 + rand() * (W - SHORE_X - 200);
    const y = 80 + rand() * (H - 160);
    if (free(x, y, 50)) bushes.push({ x: Math.round(x), y: Math.round(y) });
  }

  // Loot: one chest in town, the rest out in the wilds.
  const chests: IslandLayout["chests"] = [{ x: npc.x + 190, y: mainY + 150 }];
  for (let tries = 0; chests.length < 8 + island.tier * 2 && tries < 2500; tries += 1) {
    const at = inWilds(60);
    if (free(at.x, at.y, 70) && !chests.some((c) => Math.hypot(c.x - at.x, c.y - at.y) < 320)) chests.push(at);
  }

  const gx = garrison.x;
  const gy = garrison.y;
  const strongbox = { x: gx + garrison.w - 90, y: gy + garrison.h - 90 };
  const sigils: IslandLayout["sigils"] = [
    { ...strongbox, source: "garrison" },
    { ...trial.target, source: "hidden" },
  ];

  // Marines: garrison posts walk the camp and the gate; patrol posts cover roads and wilds.
  const gateFront = compoundBottom + 70;
  const nb = usable[0]!;
  const guardPosts: GuardPost[] = [
    { a: { x: gx + 100, y: gy + 130 }, b: { x: gx + garrison.w - 100, y: gy + 130 }, garrison: true },
    { a: { x: gx + garrison.w - 170, y: gy + 100 }, b: { x: gx + garrison.w - 170, y: gy + garrison.h - 100 }, garrison: true },
    { a: { x: gateX - 110, y: gateFront }, b: { x: gateX + gateW + 110, y: gateFront }, garrison: true },
    { a: { x: gx + 110, y: gy + garrison.h - 110 }, b: { x: gx + garrison.w * 0.5, y: gy + garrison.h - 110 }, garrison: true },
    { a: { x: reinforceFrom.x + (reinforceFrom.x < gx + 100 ? -130 : 130), y: garrisonGapY - 20 }, b: { x: reinforceFrom.x + (reinforceFrom.x < gx + 100 ? -130 : 130), y: garrisonGapY + 200 }, garrison: true },
    { a: { x: roadX + 24, y: roadTop + 60 }, b: { x: roadX + 24, y: roadBottom - 70 }, garrison: false },
    { a: { x: townX - 40, y: mainY + 40 }, b: { x: Math.min(roadX - 80, townEnd + 300), y: mainY + 40 }, garrison: false },
    { a: { x: nb.x + nb.w * 0.15, y: nb.y + nb.h - 60 }, b: { x: nb.x + nb.w * 0.85, y: nb.y + nb.h - 60 }, garrison: false },
    { a: { x: roadX + 80, y: crossY + 40 }, b: { x: gateMid - 140, y: crossY + 40 }, garrison: false },
    { a: { x: px(0.3), y: py(0.9) }, b: { x: px(0.55), y: py(0.9) }, garrison: false },
  ];
  const lieutenant: GuardPost = {
    a: { x: gx + 120, y: gy + garrison.h * 0.5 },
    b: { x: gx + garrison.w - 120, y: gy + garrison.h * 0.5 },
    garrison: true,
  };

  const bossDoor = { x: gateMid, y: compound.y + WALL + 80 };
  const ambush = [
    { x: Math.round(compound.x + compound.w * 0.2), y: Math.round(compound.y + compound.h * 0.6) },
    { x: Math.round(compound.x + compound.w * 0.8), y: Math.round(compound.y + compound.h * 0.6) },
  ];
  const ferry = { x: bossDoor.x + 190, y: bossDoor.y + 30 };

  // Garrison props block movement but not sight (marines see over barrels).
  const campProps: Rect[] = [
    { x: Math.round(gx + garrison.w * 0.36), y: Math.round(gy + garrison.h * 0.3), w: 56, h: 48 },
    { x: Math.round(gx + garrison.w * 0.58), y: Math.round(gy + garrison.h * 0.7), w: 56, h: 48 },
  ];

  const colliders: Rect[] = [...houseRects, ...treeRects, ...walls, ...fences, ...campProps, ...lakes];
  const sightBlockers: Rect[] = [...houseRects, ...walls];

  const townsfolkSpots = [
    { x: townX + 60, y: mainY + 330 },
    { x: townEnd - 80, y: mainY - 300 },
  ];
  const extraNpcs: IslandLayout["extraNpcs"] = LORE[islandId].map((rumor, i) => ({
    ...townsfolkSpots[i]!,
    name: i === 0 ? (islandId === "lantern-quay" ? "Old Wick" : "Old Salt") : "Dock Gossip",
    sprite: "px_npc_dockmother",
    rumor,
  }));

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
    lakes,
    bridges,
    campProps,
    npc,
    favourNpc,
    favour: FAVOURS[islandId],
    favourItem,
    extraNpcs,
    chests,
    sigils,
    guardPosts,
    lieutenant,
    strongbox,
    reinforceFrom,
    garrison,
    hazards,
    dens,
    monster: bp.monster,
    wilds: usable,
    trial,
    noticeBoard,
    bossGate: { x: gateMid, y: compound.y + compound.h - WALL / 2 },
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

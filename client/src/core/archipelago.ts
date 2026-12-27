import { WORLD_HALF } from "./constants";
import type { FortStars, IslandProp, Vec2 } from "./types";

export type RegionId =
  | "sunlit_shallows"
  | "ember_caldera"
  | "wreckers_graveyard"
  | "storm_belt"
  | "dreadspire_atoll";

export type NpcRole = "patrol" | "fireship" | "skirmisher" | "galleon" | "prowler" | "captain" | "boss" | "merchant";

export interface RegionDef {
  id: RegionId;
  name: string;
  cx: number;
  cy: number;
  shallow: string;
  deep: string;
  landmark: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  y: number;
  kind: "harbor" | "volcano" | "wreck" | "citadel" | "buoy" | "cove";
}

export interface FortBlueprint {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  y: number;
  radius: number;
  stars: FortStars;
  vaultGold: number;
  hp: number;
  kegs: { x: number; y: number }[];
}

export interface NpcBlueprint {
  id: string;
  name: string;
  role: NpcRole;
  region: RegionId;
  x: number;
  y: number;
  heading: number;
  hp: number;
  gold: number;
  bounty?: boolean;
}

export interface RelicBlueprint {
  id: string;
  region: RegionId;
  x: number;
  y: number;
  gold: number;
}

export interface LootBlueprint {
  id: string;
  x: number;
  y: number;
  gold: number;
  kind: "crate" | "barrel";
}

export interface CurrentRibbon {
  id: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  boost: number;
}

export interface MineBlueprint {
  id: string;
  x: number;
  y: number;
}

export interface ArchipelagoWorld {
  islands: IslandProp[];
  forts: FortBlueprint[];
  npcs: NpcBlueprint[];
  relics: RelicBlueprint[];
  loot: LootBlueprint[];
  landmarks: LandmarkDef[];
  currents: CurrentRibbon[];
  mines: MineBlueprint[];
  mortars: { id: string; x: number; y: number }[];
}

export const REGIONS: RegionDef[] = [
  { id: "sunlit_shallows", name: "Sunlit Shallows", cx: 0, cy: 0, shallow: "#1496B8", deep: "#0E7696", landmark: "Safe Harbor Lighthouse" },
  { id: "ember_caldera", name: "Ember Caldera", cx: 640, cy: -640, shallow: "#2A6B78", deep: "#1A4A52", landmark: "Smoking Caldera Spire" },
  { id: "wreckers_graveyard", name: "Wreckers' Graveyard", cx: -640, cy: -640, shallow: "#1B6B68", deep: "#124844", landmark: "Half-Sunken Galleon Ribs" },
  { id: "storm_belt", name: "Storm Belt", cx: -640, cy: 640, shallow: "#16526E", deep: "#0d3f55", landmark: "Gale Whirlpool" },
  { id: "dreadspire_atoll", name: "Dreadspire Atoll", cx: 640, cy: 640, shallow: "#174E5A", deep: "#123844", landmark: "Dreadspire Citadel" },
];

export function regionById(id: RegionId): RegionDef {
  return REGIONS.find((region) => region.id === id) ?? REGIONS[0]!;
}

export function regionAt(x: number, y: number): RegionDef {
  if (Math.hypot(x, y) < 390) return REGIONS[0]!;
  if (x >= 0 && y < 0) return REGIONS[1]!;
  if (x < 0 && y < 0) return REGIONS[2]!;
  if (x < 0 && y >= 0) return REGIONS[3]!;
  return REGIONS[4]!;
}

export function clampToWorld(pos: Vec2): Vec2 {
  return {
    x: Math.max(-WORLD_HALF + 24, Math.min(WORLD_HALF - 24, pos.x)),
    y: Math.max(-WORLD_HALF + 24, Math.min(WORLD_HALF - 24, pos.y)),
  };
}

export function worldHasNoBounds(): boolean {
  return false;
}

export function spawnPoint(_seed = 0): Vec2 {
  return { x: 36, y: 92 };
}

function isle(
  id: string,
  name: string,
  region: RegionId,
  x: number,
  y: number,
  radius: number,
  silhouette: IslandProp["silhouette"],
  reef = false,
): IslandProp {
  return {
    id,
    name,
    x,
    y,
    radius,
    kind: reef ? "reef" : "isle",
    biome: region,
    silhouette,
    hillScale: reef ? 0.7 : 1,
  };
}

export function buildArchipelago(_seed = 0): ArchipelagoWorld {
  const islands: IslandProp[] = [
    isle("isle:pearl", "Pearlwake Cay", "sunlit_shallows", -150, 70, 18, "sandbar", true),
    isle("isle:gull", "Gullsong Shoal", "sunlit_shallows", 170, -40, 16, "watch"),
    isle("isle:amber", "Amberdrift", "sunlit_shallows", -40, -190, 20, "sandbar", true),
    isle("isle:caldera-a", "Ashen Stack", "ember_caldera", 520, -500, 22, "stack", true),
    isle("isle:caldera-b", "Cinder Cay", "ember_caldera", 760, -700, 18, "stack", true),
    isle("isle:caldera-c", "Basalt Tooth", "ember_caldera", 580, -820, 20, "citadel"),
    isle("isle:wreck-a", "Keelgrave", "wreckers_graveyard", -540, -500, 24, "stack", true),
    isle("isle:wreck-b", "Rib Reef", "wreckers_graveyard", -760, -680, 20, "sandbar", true),
    isle("isle:wreck-c", "Widow Rock", "wreckers_graveyard", -500, -820, 18, "stack", true),
    isle("isle:storm-a", "Squall Crescent", "storm_belt", -540, 520, 26, "crescent"),
    isle("isle:storm-b", "Thunder Ring", "storm_belt", -780, 700, 24, "ring"),
    isle("isle:storm-c", "Gale Rock", "storm_belt", -500, 840, 18, "stack", true),
    isle("isle:dread-a", "Emerald Fang", "dreadspire_atoll", 520, 500, 22, "citadel"),
    isle("isle:dread-b", "Goldwake Atoll", "dreadspire_atoll", 800, 700, 26, "ring"),
    isle("isle:dread-c", "Citadel Spur", "dreadspire_atoll", 560, 860, 20, "watch"),
  ];

  const forts: FortBlueprint[] = [
    {
      id: "fort:shoal",
      name: "Lantern Watch",
      region: "sunlit_shallows",
      x: 210,
      y: 160,
      radius: 26,
      stars: 1,
      vaultGold: 180,
      hp: 96,
      kegs: [{ x: 222, y: 148 }],
    },
    {
      id: "fort:ember",
      name: "Cinder Battery",
      region: "ember_caldera",
      x: 700,
      y: -560,
      radius: 28,
      stars: 2,
      vaultGold: 420,
      hp: 144,
      kegs: [
        { x: 716, y: -548 },
        { x: 684, y: -572 },
      ],
    },
    {
      id: "fort:wreck",
      name: "Widow's Redoubt",
      region: "wreckers_graveyard",
      x: -700,
      y: -560,
      radius: 28,
      stars: 2,
      vaultGold: 420,
      hp: 144,
      kegs: [{ x: -684, y: -548 }],
    },
    {
      id: "fort:storm",
      name: "Galehold",
      region: "storm_belt",
      x: -700,
      y: 560,
      radius: 30,
      stars: 2,
      vaultGold: 420,
      hp: 160,
      kegs: [
        { x: -700, y: 516 },
        { x: -738, y: 586 },
        { x: -662, y: 586 },
      ],
    },
    {
      id: "fort:dread",
      name: "Dreadspire Citadel",
      region: "dreadspire_atoll",
      x: 700,
      y: 620,
      radius: 34,
      stars: 3,
      vaultGold: 950,
      hp: 220,
      kegs: [
        { x: 722, y: 604 },
        { x: 678, y: 636 },
        { x: 700, y: 652 },
      ],
    },
  ];

  const npcs: NpcBlueprint[] = [
    { id: "npc:patrol-a", name: "Shoal Patrol", role: "patrol", region: "sunlit_shallows", x: 168, y: -36, heading: 0.4, hp: 48, gold: 36 },
    { id: "npc:patrol-b", name: "Harbor Cutter", role: "patrol", region: "sunlit_shallows", x: -150, y: 188, heading: 2.1, hp: 48, gold: 34 },
    { id: "npc:merchant", name: "Drifting Merchant", role: "merchant", region: "sunlit_shallows", x: 40, y: -120, heading: 1.2, hp: 40, gold: 55 },
    { id: "npc:barge", name: "Treasure Barge", role: "merchant", region: "sunlit_shallows", x: 120, y: 40, heading: 0.4, hp: 50, gold: 80 },
    { id: "npc:redwake", name: "Captain Redwake", role: "boss", region: "ember_caldera", x: 610, y: -610, heading: 0.8, hp: 180, gold: 220, bounty: true },
    { id: "npc:redwake-escort", name: "Redwake Escort", role: "skirmisher", region: "ember_caldera", x: 640, y: -580, heading: 1.1, hp: 48, gold: 40 },
    { id: "npc:fire-a", name: "Cinder Raider", role: "fireship", region: "ember_caldera", x: 740, y: -740, heading: 1.4, hp: 64, gold: 70 },
    { id: "npc:fire-b", name: "Ash Skiff", role: "fireship", region: "ember_caldera", x: 540, y: -760, heading: 2.6, hp: 64, gold: 68 },
    { id: "npc:wraith", name: "Captain Wraithkeel", role: "captain", region: "wreckers_graveyard", x: -620, y: -640, heading: 3.1, hp: 110, gold: 210, bounty: true },
    { id: "npc:skirm-a", name: "Grave Sloop", role: "skirmisher", region: "wreckers_graveyard", x: -740, y: -520, heading: 0.2, hp: 40, gold: 48 },
    { id: "npc:skirm-b", name: "Reef Dart", role: "skirmisher", region: "wreckers_graveyard", x: -520, y: -760, heading: 1.8, hp: 40, gold: 48 },
    { id: "npc:gale", name: "Captain Galehart", role: "captain", region: "storm_belt", x: -610, y: 630, heading: 4.2, hp: 130, gold: 230, bounty: true },
    { id: "npc:galleon-a", name: "Broadside Galleon", role: "galleon", region: "storm_belt", x: -760, y: 540, heading: 0.6, hp: 96, gold: 110 },
    { id: "npc:galleon-b", name: "Stormwall", role: "galleon", region: "storm_belt", x: -540, y: 780, heading: 2.4, hp: 96, gold: 110 },
    { id: "npc:dread", name: "Dread Captain", role: "boss", region: "dreadspire_atoll", x: 640, y: 700, heading: 5.1, hp: 240, gold: 400, bounty: true },
    { id: "npc:dread-escort", name: "Citadel Guard", role: "galleon", region: "dreadspire_atoll", x: 780, y: 560, heading: 3.4, hp: 96, gold: 120 },
    { id: "npc:lane-merchant", name: "Lane Trader", role: "merchant", region: "sunlit_shallows", x: 210, y: -90, heading: 0.8, hp: 40, gold: 48 },
    { id: "npc:wreck-barge", name: "Salvage Skiff", role: "merchant", region: "wreckers_graveyard", x: -560, y: -560, heading: 2.2, hp: 40, gold: 52 },
  ];

  const relics: RelicBlueprint[] = [
    { id: "relic:wreck-1", region: "wreckers_graveyard", x: -580, y: -700, gold: 70 },
    { id: "relic:wreck-2", region: "wreckers_graveyard", x: -720, y: -740, gold: 70 },
    { id: "relic:wreck-3", region: "wreckers_graveyard", x: -640, y: -500, gold: 70 },
    { id: "relic:storm-1", region: "storm_belt", x: -580, y: 700, gold: 80 },
    { id: "relic:storm-2", region: "storm_belt", x: -740, y: 640, gold: 80 },
    { id: "relic:storm-3", region: "storm_belt", x: -660, y: 820, gold: 80 },
  ];

  const loot: LootBlueprint[] = [
    { id: "loot:near:0", x: 78, y: 118, gold: 24, kind: "crate" },
    { id: "loot:near:1", x: 8, y: 132, gold: 22, kind: "barrel" },
    { id: "loot:near:2", x: 70, y: 54, gold: 26, kind: "crate" },
    { id: "loot:bottle", x: -20, y: 40, gold: 45, kind: "crate" },
    { id: "loot:ember", x: 660, y: -600, gold: 40, kind: "barrel" },
    { id: "loot:wreck", x: -600, y: -600, gold: 38, kind: "crate" },
    { id: "loot:storm", x: -600, y: 600, gold: 42, kind: "barrel" },
    { id: "loot:dread", x: 620, y: 580, gold: 50, kind: "crate" },
    { id: "loot:lane:0", x: 240, y: 40, gold: 28, kind: "crate" },
    { id: "loot:lane:1", x: 320, y: -180, gold: 30, kind: "barrel" },
    { id: "loot:lane:2", x: -180, y: -220, gold: 26, kind: "crate" },
    { id: "loot:lane:3", x: -220, y: 240, gold: 32, kind: "barrel" },
    { id: "loot:lane:4", x: 220, y: 260, gold: 27, kind: "crate" },
    { id: "loot:ember-b", x: 580, y: -540, gold: 36, kind: "crate" },
    { id: "loot:wreck-b", x: -700, y: -620, gold: 34, kind: "barrel" },
    { id: "loot:storm-b", x: -640, y: 520, gold: 38, kind: "crate" },
    { id: "loot:lane:ember:0", x: 180, y: -160, gold: 22, kind: "crate" },
    { id: "loot:lane:ember:1", x: 300, y: -280, gold: 24, kind: "barrel" },
    { id: "loot:lane:ember:2", x: 420, y: -400, gold: 26, kind: "crate" },
    { id: "loot:lane:wreck:0", x: -180, y: -160, gold: 22, kind: "barrel" },
    { id: "loot:lane:wreck:1", x: -300, y: -280, gold: 24, kind: "crate" },
    { id: "loot:lane:wreck:2", x: -420, y: -400, gold: 26, kind: "barrel" },
    { id: "loot:lane:storm:0", x: -180, y: 180, gold: 22, kind: "crate" },
    { id: "loot:lane:storm:1", x: -300, y: 300, gold: 24, kind: "barrel" },
    { id: "loot:lane:storm:2", x: -420, y: 420, gold: 26, kind: "crate" },
    { id: "loot:lane:dread:0", x: 180, y: 180, gold: 22, kind: "barrel" },
    { id: "loot:lane:dread:1", x: 300, y: 300, gold: 24, kind: "crate" },
    { id: "loot:lane:dread:2", x: 420, y: 420, gold: 26, kind: "barrel" },
  ];

  const landmarks: LandmarkDef[] = [
    { id: "mark:harbor", name: "Safe Harbor", region: "sunlit_shallows", x: 0, y: 0, kind: "harbor" },
    { id: "mark:volcano", name: "Smoking Caldera Spire", region: "ember_caldera", x: 640, y: -640, kind: "volcano" },
    { id: "mark:wreck", name: "Half-Sunken Galleon Ribs", region: "wreckers_graveyard", x: -640, y: -640, kind: "wreck" },
    { id: "mark:citadel", name: "Dreadspire Citadel", region: "dreadspire_atoll", x: 700, y: 620, kind: "citadel" },
    { id: "buoy:ember", name: "Caldera Buoy", region: "ember_caldera", x: 480, y: -480, kind: "buoy" },
    { id: "buoy:wreck", name: "Graveyard Buoy", region: "wreckers_graveyard", x: -480, y: -480, kind: "buoy" },
    { id: "buoy:storm", name: "Storm Buoy", region: "storm_belt", x: -480, y: 480, kind: "buoy" },
    { id: "buoy:dread", name: "Atoll Buoy", region: "dreadspire_atoll", x: 480, y: 480, kind: "buoy" },
  ];

  const currents: CurrentRibbon[] = [
    { id: "current:1", x: -620, y: 560, angle: 0.4, length: 90, boost: 1.35 },
    { id: "current:2", x: -700, y: 700, angle: -0.8, length: 110, boost: 0.72 },
    { id: "current:3", x: -540, y: 760, angle: 1.1, length: 80, boost: 1.28 },
  ];

  const mines: MineBlueprint[] = [
    { id: "mine:1", x: -500, y: 600 },
    { id: "mine:2", x: 560, y: -520 },
    { id: "mine:3", x: 600, y: 540 },
  ];

  const mortars = [
    { id: "mortar:1", x: 600, y: -700 },
    { id: "mortar:2", x: 760, y: -620 },
  ];

  return { islands, forts, npcs, relics, loot, landmarks, currents, mines, mortars };
}

export function fortPayout(stars: FortStars): number {
  if (stars === 3) return 950;
  if (stars === 2) return 420;
  return 180;
}

export function regionPalette(id: RegionId): { shallow: string; deep: string } {
  const region = regionById(id);
  return { shallow: region.shallow, deep: region.deep };
}

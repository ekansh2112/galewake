export type ZoneId = 1 | 2 | 3 | 4;

export type Biome =
  | "coral_atoll"
  | "brass_observatory"
  | "obsidian_caldera"
  | "glacier_spire";

export type ModuleId = "wing" | "vane" | "astrolabe" | "plating";

export type ScreenId =
  | "welcome"
  | "port"
  | "sail"
  | "ranks"
  | "discovery"
  | "sunk"
  | "map";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Island {
  id: string;
  name: string;
  biome: Biome;
  zone: ZoneId;
  x: number;
  y: number;
  radius: number;
  chestGold: number;
  lore: string;
  landmarkIndex: number;
  landmarkCount: number;
}

export interface Shoal {
  id: string;
  x: number;
  y: number;
  radius: number;
  zone: ZoneId;
}

export interface Geyser {
  id: string;
  x: number;
  y: number;
  radius: number;
  period: number;
  phase: number;
  zone: ZoneId;
}

export interface Gyre {
  id: string;
  x: number;
  y: number;
  radius: number;
  zone: ZoneId;
}

export interface Squall {
  id: string;
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  zone: ZoneId;
}

export interface CutterPatrol {
  id: string;
  cx: number;
  cy: number;
  radius: number;
  speed: number;
  phase: number;
  zone: ZoneId;
}

export interface WindRibbon {
  id: string;
  points: Vec2[];
  width: number;
  zone: ZoneId;
}

export interface FortTower {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
}

export interface PirateFort {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  towers: FortTower[];
  vaultGold: number;
}

export interface OutpostDock {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface TreasureCove {
  id: string;
  name: string;
  x: number;
  y: number;
  gold: number;
}

export interface SeaCrate {
  id: string;
  x: number;
  y: number;
  gold: number;
  kind: "crate" | "barrel";
}

export interface WindRing {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface NpcSpawn {
  id: string;
  kind: "raider" | "merchant";
  x: number;
  y: number;
  heading: number;
  hp: number;
  gold: number;
}

export interface World {
  seed: number;
  seasonId: string;
  seasonName: string;
  voyageNumber: number;
  homePort: Vec2;
  islands: Island[];
  shoals: Shoal[];
  geysers: Geyser[];
  gyres: Gyre[];
  squalls: Squall[];
  cutters: CutterPatrol[];
  ribbons: WindRibbon[];
  forts: PirateFort[];
  outposts: OutpostDock[];
  coves: TreasureCove[];
  crates: SeaCrate[];
  rings: WindRing[];
  npcs: NpcSpawn[];
}

export interface Upgrades {
  wing: number;
  vane: number;
  astrolabe: number;
  plating: number;
}

export interface BeaconRecord {
  islandId: string;
  firstCharted: boolean;
  plantedAt: number;
  waypointHits: number;
}

export interface CaptainProfile {
  handle: string;
  authProvider: "guest" | "google";
  bankedGold: number;
  upgrades: Upgrades;
  beacons: Record<string, BeaconRecord>;
  lifetimeBanked: number;
  voyagesCompleted: number;
}

export interface RunState {
  unbankedGold: number;
  cargo: number;
  hull: number;
  maxHull: number;
  gust: number;
  startedAt: number;
  islandsLooted: string[];
}

export interface RankRow {
  handle: string;
  gold: number;
  note: string;
  you?: boolean;
}

export const ZONE_NAMES: Record<ZoneId, string> = {
  1: "Sunlit Atolls",
  2: "Tradewind Shoals",
  3: "Monsoon Maelstrom",
  4: "Corsair Reach",
};

export const BIOME_LABELS: Record<Biome, string> = {
  coral_atoll: "Coral Atoll",
  brass_observatory: "Brass Observatory",
  obsidian_caldera: "Obsidian Caldera",
  glacier_spire: "Glacier Spire",
};

export const MODULE_META: Record<
  ModuleId,
  { title: string; blurb: string; icon: string }
> = {
  wing: {
    title: "Wing Rigging",
    blurb: "Top speed & wider wake-draft boost",
    icon: "wing",
  },
  vane: {
    title: "Sun-Vane",
    blurb: "Parts Sun-Mist & spots Wind Ribbons",
    icon: "vane",
  },
  astrolabe: {
    title: "Astrolabe",
    blurb: "Atlas range for Vaults & Bounties",
    icon: "astrolabe",
  },
  plating: {
    title: "Copper Plating",
    blurb: "+1 Hull Heart & stronger Tow-Line",
    icon: "plating",
  },
};

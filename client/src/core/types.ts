export type ModuleId = "wing" | "vane" | "astrolabe" | "plating";

export type ScreenId = "title" | "sail" | "harbor" | "map" | "sunk" | "paused";

export interface Vec2 {
  x: number;
  y: number;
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
  hull: number;
  maxHull: number;
  startedAt: number;
  fortsRaided: number;
  rivalsSunk: number;
}

export interface RankRow {
  handle: string;
  gold: number;
  note: string;
  you?: boolean;
}

export type FortStars = 1 | 2 | 3;

export interface IslandProp {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  kind: "isle" | "reef";
  biome: "sunlit_shoals" | "redwake_archipelago" | "emerald_atolls" | "iron_bastion";
  silhouette: "sandbar" | "watch" | "stack" | "crescent" | "ring" | "citadel";
  hillScale: number;
}

export interface FortProp {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  stars: FortStars;
  vaultGold: number;
  hp: number;
  maxHp: number;
}

export interface LootProp {
  id: string;
  x: number;
  y: number;
  gold: number;
  kind: "crate" | "barrel";
}

export interface NpcProp {
  id: string;
  kind: "raider";
  x: number;
  y: number;
  heading: number;
  hp: number;
  gold: number;
}

export interface ChunkData {
  cx: number;
  cy: number;
  islands: IslandProp[];
  forts: FortProp[];
  loot: LootProp[];
  npcs: NpcProp[];
}

export const MODULE_META: Record<
  ModuleId,
  { title: string; blurb: string; icon: string }
> = {
  plating: {
    title: "Hull Armor",
    blurb: "Extra hearts before the sea claims you",
    icon: "🛡️",
  },
  vane: {
    title: "Cannons",
    blurb: "Heavier broadsides along your aim line",
    icon: "💣",
  },
  wing: {
    title: "Wind Sails",
    blurb: "Faster cruise across the open sea",
    icon: "⛵",
  },
  astrolabe: {
    title: "Loot Magnet",
    blurb: "Modest pickup radius, +25% per level",
    icon: "🧲",
  },
};

export const UPGRADE_ORDER: ModuleId[] = ["plating", "vane", "wing", "astrolabe"];

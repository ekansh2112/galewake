import type { RegionId } from "./archipelago";
import type { PerkId } from "./perks";
import type { ContractProgress } from "./contracts";
import type { ShipClassId } from "./ships";

export type ModuleId = "wing" | "vane" | "astrolabe" | "plating";

export type ScreenId = "title" | "board" | "sail" | "harbor" | "map" | "sunk" | "paused" | "perks" | "chain" | "ranks";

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
  shipClass: ShipClassId;
  unlockedShips: ShipClassId[];
}

export interface RunState {
  unbankedGold: number;
  hull: number;
  maxHull: number;
  startedAt: number;
  fortsRaided: number;
  rivalsSunk: number;
  contractsCompleted: number;
  relicsCollected: number;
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
  biome: RegionId;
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
  kind: "crate" | "barrel" | "relic" | "repair";
}

export interface NpcProp {
  id: string;
  kind: "raider" | "merchant";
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

export interface VoyageMeta {
  perks: PerkId[];
  contract: ContractProgress | null;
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

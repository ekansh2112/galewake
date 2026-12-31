/** Domain models for Galewake — The Shattered Wake. UI-independent. */

export const WORLD_WIDTH = 6400;
export const WORLD_HEIGHT = 6400;
export const SAVE_SCHEMA_VERSION = 1 as const;
export const FOG_GRID_SIZE = 128;
export const ECHO_SOCKET_CAP = 2;
export const MAX_HEAT = 3;
export const MAX_UPGRADE_LEVEL = 5;
export const STARTING_GOLD = 120;
export const STARTING_HEARTS = 5;
export const HOME_ISLAND_ID: IslandId = "lantern-quay";

export type IslandId =
  | "lantern-quay"
  | "cinder-shoals"
  | "bellmarket"
  | "glassreef"
  | "mirelight-mangrove"
  | "iron-spire";

export type BossId =
  | "harbor-reeve"
  | "kiln-colossus"
  | "bellwarden"
  | "glass-tide-maw"
  | "mire-cantor"
  | "admiral-veyra";

export type IslandTier = 1 | 2 | 3;

export type BiomeId =
  | "lantern-harbor"
  | "cinder-volcanic"
  | "bell-market"
  | "glass-reef"
  | "mire-mangrove"
  | "iron-citadel";

export type EchoArtId =
  | "tempest-blade"
  | "cinderwake"
  | "tidebreaker"
  | "ash-shadow";

export type UpgradeId = "hull" | "sail-speed" | "cutlass-edge" | "max-hearts" | "cannon";

export type NeedleId = "gold" | "crimson" | "cyan";

export type NeedleKind = "trade-bell" | "danger-flare" | "relic-hum";

export type HeatLevel = 0 | 1 | 2 | 3;

export type EndingId = "liberator" | "corsair" | "broker";

export type FactionId = "townsfolk" | "corsairs" | "brokers" | "armada";

export type ChoiceStance = "aid" | "smuggle" | "raid" | "broker";

export type VoyageMode = "sea" | "foot";

export type CombatStance = "sea" | "foot";

export type RumorSource = "bottle" | "whisper";

export type TargetKind = "trade" | "danger" | "relic";

export interface Vec2 {
  x: number;
  y: number;
}

export interface LootEntry {
  id: string;
  name: string;
  gold: number;
  weight: number;
  kind: "gold" | "heart" | "rumor" | "material" | "relic";
}

export interface NpcChoiceOption {
  id: string;
  label: string;
  stance: ChoiceStance;
  heatDelta: number;
  goldDelta: number;
  faction: FactionId;
}

export interface NpcChoiceDef {
  id: string;
  npcName: string;
  prompt: string;
  options: NpcChoiceOption[];
}

export interface WindglassTargetDef {
  id: string;
  kind: TargetKind;
  needle: NeedleId;
  name: string;
  position: Vec2;
  islandId: IslandId;
}

export interface RumorDef {
  id: string;
  source: RumorSource;
  islandId: IslandId;
  targetId: string;
  needle: NeedleId;
  text: string;
}

export interface AttackPattern {
  id: string;
  name: string;
  damage: number;
  telegraphMs: number;
  cooldownMs: number;
  range: number;
  knockback: number;
}

export interface BossPhaseDef {
  index: number;
  name: string;
  /** Inclusive upper HP ratio at which this phase begins (1 = full HP). */
  hpThreshold: number;
  attackPatternIds: string[];
}

export interface BossReward {
  gold: number;
  echoArtId?: EchoArtId;
  rumorId?: string;
  claimsDock: boolean;
}

export interface BossDef {
  id: BossId;
  name: string;
  islandId: IslandId;
  maxHp: number;
  phases: BossPhaseDef[];
  attacks: AttackPattern[];
  rewards: BossReward;
  position: Vec2;
}

export interface IslandDef {
  id: IslandId;
  name: string;
  tier: IslandTier;
  biome: BiomeId;
  position: Vec2;
  radius: number;
  dockingRadius: number;
  bossId: BossId;
  lootTable: LootEntry[];
  choices: NpcChoiceDef[];
  rumors: RumorDef[];
  targets: WindglassTargetDef[];
  blurb: string;
}

export interface WorldDef {
  width: number;
  height: number;
  islands: IslandDef[];
  bosses: BossDef[];
}

export interface UpgradeLevels {
  hull: number;
  "sail-speed": number;
  "cutlass-edge": number;
  "max-hearts": number;
  cannon: number;
}

export interface EchoLoadout {
  unlocked: EchoArtId[];
  sockets: [EchoArtId | null, EchoArtId | null];
  charge: Record<EchoArtId, number>;
  cooldownRemainingMs: Record<EchoArtId, number>;
}

export interface ChoiceRecord {
  choiceId: string;
  optionId: string;
  islandId: IslandId;
  stance: ChoiceStance;
  heatDelta: number;
  at: number;
}

export interface RumorProgress {
  collectedIds: string[];
  confirmedTargetIds: string[];
  claimedTargetIds: string[];
}

export interface BossRuntime {
  bossId: BossId;
  hp: number;
  maxHp: number;
  phaseIndex: number;
  defeated: boolean;
}

export interface PlayerRuntime {
  position: Vec2;
  heading: number;
  mode: VoyageMode;
  hearts: number;
  maxHearts: number;
  invulnerableUntil: number;
  dockedIslandId: IslandId | null;
}

export interface FogSnapshot {
  gridSize: number;
  worldWidth: number;
  worldHeight: number;
  cellsBase64: string;
}

export interface VoyageSummary {
  voyageId: string;
  updatedAt: number;
  gold: number;
  heat: HeatLevel;
  claimedIslandCount: number;
  discoveredIslandCount: number;
  defeatedBossCount: number;
  explorationPercent: number;
  ending: EndingId | null;
  playtimeMs: number;
  dockedIslandId: IslandId | null;
}

export interface SaveState {
  version: typeof SAVE_SCHEMA_VERSION;
  voyageId: string;
  createdAt: number;
  updatedAt: number;
  playtimeMs: number;
  gold: number;
  heat: HeatLevel;
  player: PlayerRuntime;
  upgrades: UpgradeLevels;
  echo: EchoLoadout;
  choices: ChoiceRecord[];
  rumors: RumorProgress;
  discoveredIslandIds: IslandId[];
  claimedIslandIds: IslandId[];
  claimedDockIds: IslandId[];
  bosses: Record<BossId, BossRuntime>;
  fog: FogSnapshot;
  ending: EndingId | null;
  admiralDefeated: boolean;
  /** Per-island progress toward the boss gate. Missing in saves from before Dec 31 2026. */
  islands?: Partial<Record<IslandId, IslandProgress>>;
  /** Gold on the captain's head; carries across islands and the sea. Missing in older saves. */
  bounty?: number;
  /** A treasure map from a night bottle: an X waits on this island. Missing in older saves. */
  treasure?: { islandId: IslandId; seed: number } | null;
  /** Treasures dug up this voyage. */
  treasuresDug?: number;
}

export interface IslandProgress {
  /** Wake Sigils found here: from the favour NPC, the garrison and a hidden spot. */
  sigils: Array<"favour" | "garrison" | "hidden">;
  itemFound: boolean;
  favourDone: boolean;
  /** The monster den holding the favour item was destroyed. */
  denCleared?: boolean;
  /** The garrison lieutenant's strongbox key is in the captain's pocket. */
  keyTaken?: boolean;
}

export interface DerivedStats {
  maxHull: number;
  sailSpeed: number;
  cutlassDamage: number;
  cannonDamage: number;
  maxHearts: number;
  visionRadius: number;
}

export interface HeatModifiers {
  heat: HeatLevel;
  priceMultiplier: number;
  patrolDensity: number;
  bountyHunterChance: number;
  repairFee: number;
}

export interface NeedleReading {
  needle: NeedleId;
  kind: NeedleKind;
  targetId: string | null;
  targetName: string | null;
  bearingRad: number;
  wobbleRad: number;
  locked: boolean;
  confirmed: boolean;
  distance: number | null;
}

export interface WindglassReading {
  gold: NeedleReading;
  crimson: NeedleReading;
  cyan: NeedleReading;
}

export interface DamageRequest {
  attackerDamage: number;
  defenderArmor: number;
  critChance: number;
  critMultiplier: number;
  nowMs: number;
  invulnerableUntil: number;
  rng: () => number;
}

export interface DamageResult {
  applied: boolean;
  damage: number;
  crit: boolean;
  reason: "hit" | "iframe" | "immune";
}

export interface KnockbackResult {
  vx: number;
  vy: number;
}

export interface SalvageResult {
  dockId: IslandId;
  repairFee: number;
  goldAfter: number;
  heartsRestored: number;
  position: Vec2;
}

export interface SaveHealth {
  ok: boolean;
  backend: "indexeddb" | "localstorage" | "memory";
  hasSave: boolean;
  schemaVersion: number | null;
  message: string;
}

export type GameEventName =
  | "voyage:started"
  | "voyage:continued"
  | "voyage:reset"
  | "save:written"
  | "fog:revealed"
  | "island:discovered"
  | "island:claimed"
  | "rumor:collected"
  | "choice:applied"
  | "heat:changed"
  | "echo:unlocked"
  | "echo:equipped"
  | "upgrade:purchased"
  | "boss:phase"
  | "boss:defeated"
  | "combat:hit"
  | "player:salvaged"
  | "ending:resolved";

export interface GameEventPayloads {
  "voyage:started": { voyageId: string };
  "voyage:continued": { voyageId: string };
  "voyage:reset": { voyageId: string };
  "save:written": { updatedAt: number };
  "fog:revealed": { explorationPercent: number };
  "island:discovered": { islandId: IslandId };
  "island:claimed": { islandId: IslandId };
  "rumor:collected": { rumorId: string };
  "choice:applied": { choiceId: string; optionId: string; heat: HeatLevel };
  "heat:changed": { heat: HeatLevel };
  "echo:unlocked": { artId: EchoArtId };
  "echo:equipped": { sockets: [EchoArtId | null, EchoArtId | null] };
  "upgrade:purchased": { upgradeId: UpgradeId; level: number };
  "boss:phase": { bossId: BossId; phaseIndex: number };
  "boss:defeated": { bossId: BossId };
  "combat:hit": { damage: number; crit: boolean };
  "player:salvaged": SalvageResult;
  "ending:resolved": { ending: EndingId };
}

export type GameEventHandler<K extends GameEventName> = (
  payload: GameEventPayloads[K],
) => void;

import type {
  DerivedStats,
  HeatLevel,
  UpgradeId,
  UpgradeLevels,
} from "./types";
import { MAX_UPGRADE_LEVEL, STARTING_HEARTS } from "./types";
import { adjustedPrice } from "./heatAndChoices";
import { SAIL_SPEED_PER_LEVEL, SEA_MAX_SPEED } from "../input/stickMath";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  baseCost: number;
  costGrowth: number;
  perLevel: number;
}

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = {
  hull: {
    id: "hull",
    name: "Hull",
    baseCost: 40,
    costGrowth: 1.45,
    perLevel: 18,
  },
  "sail-speed": {
    id: "sail-speed",
    name: "Sail Speed",
    baseCost: 35,
    costGrowth: 1.4,
    perLevel: SAIL_SPEED_PER_LEVEL,
  },
  "cutlass-edge": {
    id: "cutlass-edge",
    name: "Cutlass Edge",
    baseCost: 38,
    costGrowth: 1.42,
    perLevel: 3,
  },
  "max-hearts": {
    id: "max-hearts",
    name: "Max Hearts",
    baseCost: 50,
    costGrowth: 1.55,
    perLevel: 1,
  },
  cannon: {
    id: "cannon",
    name: "Cannon",
    baseCost: 42,
    costGrowth: 1.44,
    perLevel: 4,
  },
};

export const UPGRADE_IDS = Object.keys(UPGRADE_DEFS) as UpgradeId[];

export function createStartingUpgrades(): UpgradeLevels {
  return {
    hull: 0,
    "sail-speed": 0,
    "cutlass-edge": 0,
    "max-hearts": 0,
    cannon: 0,
  };
}

export function upgradeCost(
  upgradeId: UpgradeId,
  currentLevel: number,
  heat: HeatLevel,
): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) {
    throw new Error(`${upgradeId} is already at max level`);
  }
  const def = UPGRADE_DEFS[upgradeId];
  const raw = Math.round(def.baseCost * def.costGrowth ** currentLevel);
  return adjustedPrice(raw, heat);
}

export function canPurchaseUpgrade(options: {
  upgrades: UpgradeLevels;
  upgradeId: UpgradeId;
  gold: number;
  heat: HeatLevel;
}): { ok: boolean; cost: number; reason?: string } {
  const level = options.upgrades[options.upgradeId];
  if (level >= MAX_UPGRADE_LEVEL) {
    return { ok: false, cost: 0, reason: "max-level" };
  }
  const cost = upgradeCost(options.upgradeId, level, options.heat);
  if (options.gold < cost) {
    return { ok: false, cost, reason: "insufficient-gold" };
  }
  return { ok: true, cost };
}

export function purchaseUpgrade(options: {
  upgrades: UpgradeLevels;
  upgradeId: UpgradeId;
  gold: number;
  heat: HeatLevel;
}): { upgrades: UpgradeLevels; gold: number; cost: number; level: number } {
  const check = canPurchaseUpgrade(options);
  if (!check.ok) {
    throw new Error(check.reason ?? "Cannot purchase upgrade");
  }
  const level = options.upgrades[options.upgradeId] + 1;
  return {
    upgrades: { ...options.upgrades, [options.upgradeId]: level },
    gold: options.gold - check.cost,
    cost: check.cost,
    level,
  };
}

export function deriveStats(upgrades: UpgradeLevels): DerivedStats {
  return {
    maxHull: 100 + upgrades.hull * UPGRADE_DEFS.hull.perLevel,
    sailSpeed: SEA_MAX_SPEED + upgrades["sail-speed"] * SAIL_SPEED_PER_LEVEL,
    cutlassDamage: 10 + upgrades["cutlass-edge"] * UPGRADE_DEFS["cutlass-edge"].perLevel,
    cannonDamage: 16 + (upgrades.cannon ?? 0) * UPGRADE_DEFS.cannon.perLevel,
    maxHearts: STARTING_HEARTS + upgrades["max-hearts"] * UPGRADE_DEFS["max-hearts"].perLevel,
    visionRadius: 260 + upgrades.hull * 8,
  };
}

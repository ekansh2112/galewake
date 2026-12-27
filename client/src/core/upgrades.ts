import type { ModuleId, Upgrades } from "./types";

export const MAX_MODULE_LEVEL = 5;

export function clampLevel(level: number): number {
  return Math.max(1, Math.min(MAX_MODULE_LEVEL, Math.floor(level)));
}

export function defaultUpgrades(): Upgrades {
  return { wing: 1, vane: 1, astrolabe: 1, plating: 1 };
}

export function wingStats(level: number) {
  const lv = clampLevel(level);
  return {
    cruiseSpeed: 148 + (lv - 1) * 16,
    turnRate: 3.2 + (lv - 1) * 0.18,
    draftRadius: 50 + (lv - 1) * 10,
    ribbonBoost: 1.16 + (lv - 1) * 0.035,
  };
}

export function sunVaneStats(level: number) {
  const lv = clampLevel(level);
  return {
    mistRadius: 210 + (lv - 1) * 34,
    ribbonSight: 260 + (lv - 1) * 48,
  };
}

export function astrolabeStats(level: number) {
  const lv = clampLevel(level);
  return {
    atlasRange: 480 + (lv - 1) * 170,
    revealUnflagged: lv >= 2,
    revealBounties: lv >= 3,
    revealVaults: lv >= 2,
  };
}

export function platingStats(level: number) {
  const lv = clampLevel(level);
  return {
    maxHull: 2 + lv,
    shoalDamage: Math.max(0.4, 1 - (lv - 1) * 0.14),
    towFactor: Math.max(0.58, 0.84 - (lv - 1) * 0.05),
  };
}

const COST_BASE: Record<ModuleId, number> = {
  wing: 150,
  vane: 160,
  astrolabe: 250,
  plating: 170,
};

/** Cost to raise a module from `currentLevel` to the next tier. Null at max. */
export function upgradeCost(module: ModuleId, currentLevel: number): number | null {
  const lv = clampLevel(currentLevel);
  if (lv >= MAX_MODULE_LEVEL) return null;
  if (module === "plating") return COST_BASE.plating * (lv + 1);
  return COST_BASE[module] * lv;
}

export function applyUpgrade(
  upgrades: Upgrades,
  module: ModuleId,
  bankedGold: number,
): { upgrades: Upgrades; bankedGold: number; spent: number } | null {
  const cost = upgradeCost(module, upgrades[module]);
  if (cost === null || bankedGold < cost) return null;
  return {
    upgrades: { ...upgrades, [module]: upgrades[module] + 1 },
    bankedGold: bankedGold - cost,
    spent: cost,
  };
}

export function boatPower(upgrades: Upgrades): number {
  return upgrades.wing + upgrades.vane + upgrades.astrolabe + upgrades.plating;
}

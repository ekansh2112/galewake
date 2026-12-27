import { MAX_MODULE_LEVEL } from "./constants";
import { pickupRadius } from "./loot";
import type { ModuleId, Upgrades } from "./types";

export function clampLevel(level: number): number {
  return Math.max(1, Math.min(MAX_MODULE_LEVEL, Math.floor(level)));
}

export function defaultUpgrades(): Upgrades {
  return { wing: 1, vane: 1, astrolabe: 1, plating: 1 };
}

/** Hull Armor: LV 2 shows 5 hearts, LV 3 shows 6. */
export function hullStats(level: number) {
  const lv = clampLevel(level);
  return { maxHull: 3 + lv };
}

/** Cannons: LV 2 = 24 DMG, LV 3 = 32 DMG. */
export function cannonStats(level: number) {
  const lv = clampLevel(level);
  return { damage: 8 * (lv + 1) };
}

/** Wind Sails: LV 1 = 22 kt so the sloop feels snappy from the first second. */
export function sailStats(level: number) {
  const lv = clampLevel(level);
  return { knots: 19 + 3 * lv };
}

/** Loot Magnet: LV 1 pickup is a tight 4.0 m hull radius, then +25% per level. */
export function magnetStats(level: number) {
  const lv = clampLevel(level);
  return { range: pickupRadius(lv) };
}

const COST_BASE: Record<ModuleId, number> = {
  wing: 150,
  vane: 160,
  astrolabe: 250,
  plating: 170,
};

/** Cost to raise a module from `currentLevel` to the next tier. Null at max. Matches the live harbor API. */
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

export function upgradePreview(module: ModuleId, level: number): {
  fromLabel: string;
  toLabel: string;
  fromValue: number;
  toValue: number;
  unit: string;
} {
  const lv = clampLevel(level);
  const next = Math.min(MAX_MODULE_LEVEL, lv + 1);
  if (module === "plating") {
    return {
      fromLabel: `${hullStats(lv).maxHull} ♥`,
      toLabel: `${hullStats(next).maxHull} ♥`,
      fromValue: hullStats(lv).maxHull,
      toValue: hullStats(next).maxHull,
      unit: "♥",
    };
  }
  if (module === "vane") {
    return {
      fromLabel: `${cannonStats(lv).damage} DMG`,
      toLabel: `${cannonStats(next).damage} DMG`,
      fromValue: cannonStats(lv).damage,
      toValue: cannonStats(next).damage,
      unit: "DMG",
    };
  }
  if (module === "wing") {
    return {
      fromLabel: `${sailStats(lv).knots} kt`,
      toLabel: `${sailStats(next).knots} kt`,
      fromValue: sailStats(lv).knots,
      toValue: sailStats(next).knots,
      unit: "kt",
    };
  }
  return {
    fromLabel: `${magnetStats(lv).range.toFixed(1)}m`,
    toLabel: `${magnetStats(next).range.toFixed(1)}m`,
    fromValue: magnetStats(lv).range,
    toValue: magnetStats(next).range,
    unit: "m",
  };
}

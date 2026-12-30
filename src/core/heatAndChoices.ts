import type {
  ChoiceRecord,
  ChoiceStance,
  EndingId,
  HeatLevel,
  HeatModifiers,
  IslandId,
  NpcChoiceDef,
  NpcChoiceOption,
} from "./types";
import { MAX_HEAT } from "./types";
import { allChoices, getIsland } from "./worldData";

const PRICE_BY_HEAT: Record<HeatLevel, number> = {
  0: 1,
  1: 1.15,
  2: 1.35,
  3: 1.6,
};

const PATROL_BY_HEAT: Record<HeatLevel, number> = {
  0: 0.15,
  1: 0.4,
  2: 0.7,
  3: 1,
};

const BOUNTY_BY_HEAT: Record<HeatLevel, number> = {
  0: 0,
  1: 0.12,
  2: 0.38,
  3: 0.72,
};

const REPAIR_BY_HEAT: Record<HeatLevel, number> = {
  0: 12,
  1: 18,
  2: 28,
  3: 42,
};

export const HEAT_DECAY_MS = 10000;

export function clampHeat(value: number): HeatLevel {
  const clamped = Math.max(0, Math.min(MAX_HEAT, Math.round(value)));
  return clamped as HeatLevel;
}

export function islandMarineCount(tier: number, heat: number): number {
  return Math.min(6, 1 + Math.max(1, tier) + clampHeat(heat));
}

export function marineHitPoints(tier: number, heat: number): number {
  return 22 + Math.max(1, tier) * 6 + clampHeat(heat) * 8;
}

export function decayHeatOverTime(
  heat: HeatLevel,
  quietMs: number,
  dtMs: number,
  seen: boolean,
): { heat: HeatLevel; quietMs: number } {
  if (seen || heat <= 0) {
    return { heat, quietMs: 0 };
  }
  const nextQuiet = quietMs + Math.max(0, dtMs);
  if (nextQuiet < HEAT_DECAY_MS) {
    return { heat, quietMs: nextQuiet };
  }
  return { heat: clampHeat(heat - 1), quietMs: nextQuiet - HEAT_DECAY_MS };
}

export function applyHeatDelta(heat: HeatLevel, delta: number): HeatLevel {
  return clampHeat(heat + delta);
}

export function heatModifiers(heat: HeatLevel): HeatModifiers {
  return {
    heat,
    priceMultiplier: PRICE_BY_HEAT[heat],
    patrolDensity: PATROL_BY_HEAT[heat],
    bountyHunterChance: BOUNTY_BY_HEAT[heat],
    repairFee: REPAIR_BY_HEAT[heat],
  };
}

export function findChoice(choiceId: string): NpcChoiceDef {
  const choice = allChoices().find((entry) => entry.id === choiceId);
  if (!choice) {
    throw new Error(`Unknown choice: ${choiceId}`);
  }
  return choice;
}

export function findChoiceOption(
  choiceId: string,
  optionId: string,
): { choice: NpcChoiceDef; option: NpcChoiceOption; islandId: IslandId } {
  const choice = findChoice(choiceId);
  const option = choice.options.find((entry) => entry.id === optionId);
  if (!option) {
    throw new Error(`Unknown option ${optionId} for choice ${choiceId}`);
  }
  const island = allChoicesIsland(choiceId);
  return { choice, option, islandId: island };
}

function allChoicesIsland(choiceId: string): IslandId {
  for (const islandId of [
    "lantern-quay",
    "cinder-shoals",
    "bellmarket",
    "glassreef",
    "mirelight-mangrove",
    "iron-spire",
  ] as IslandId[]) {
    if (getIsland(islandId).choices.some((choice) => choice.id === choiceId)) {
      return islandId;
    }
  }
  throw new Error(`Choice ${choiceId} is not bound to an island`);
}

export function applyChoice(options: {
  heat: HeatLevel;
  gold: number;
  choices: ChoiceRecord[];
  choiceId: string;
  optionId: string;
  nowMs: number;
}): {
  heat: HeatLevel;
  gold: number;
  choices: ChoiceRecord[];
  record: ChoiceRecord;
} {
  if (options.choices.some((record) => record.choiceId === options.choiceId)) {
    throw new Error(`Choice ${options.choiceId} has already been resolved`);
  }
  const { option, islandId } = findChoiceOption(options.choiceId, options.optionId);
  if (options.gold + option.goldDelta < 0) {
    throw new Error("Not enough gold for this choice");
  }
  const record: ChoiceRecord = {
    choiceId: options.choiceId,
    optionId: options.optionId,
    islandId,
    stance: option.stance,
    heatDelta: option.heatDelta,
    at: options.nowMs,
  };
  return {
    heat: applyHeatDelta(options.heat, option.heatDelta),
    gold: options.gold + option.goldDelta,
    choices: [...options.choices, record],
    record,
  };
}

export function countStance(
  choices: ChoiceRecord[],
  stances: ChoiceStance[],
): number {
  return choices.filter((record) => stances.includes(record.stance)).length;
}

/**
 * Endings resolve only after Admiral Veyra falls.
 * Liberator: low heat and more aid than raids.
 * Corsair: high heat and more raids/smuggles than aid.
 * Broker: mixed ledger, balanced heat, or broker-majority choices.
 */
export function evaluateEnding(options: {
  admiralDefeated: boolean;
  heat: HeatLevel;
  choices: ChoiceRecord[];
}): EndingId | null {
  if (!options.admiralDefeated) {
    return null;
  }
  const aid = countStance(options.choices, ["aid"]);
  const crime = countStance(options.choices, ["smuggle", "raid"]);
  const broker = countStance(options.choices, ["broker"]);

  if (broker > aid && broker > crime) {
    return "broker";
  }
  if (options.heat <= 1 && aid >= crime) {
    return "liberator";
  }
  if (options.heat >= 2 && crime > aid) {
    return "corsair";
  }
  return "broker";
}

export function adjustedPrice(basePrice: number, heat: HeatLevel): number {
  return Math.ceil(basePrice * heatModifiers(heat).priceMultiplier);
}

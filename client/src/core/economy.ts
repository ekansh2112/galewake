import { CARGO_CAPACITY, STARTING_BANKED_GOLD } from "./constants";
import { defaultUpgrades, platingStats } from "./upgrades";
import type { CaptainProfile, RunState, Upgrades } from "./types";

export function createProfile(handle: string): CaptainProfile {
  const clean = normalizeHandle(handle);
  return {
    handle: clean,
    authProvider: "guest",
    bankedGold: STARTING_BANKED_GOLD,
    upgrades: defaultUpgrades(),
    beacons: {},
    lifetimeBanked: 0,
    voyagesCompleted: 0,
  };
}

export function normalizeHandle(handle: string): string {
  const trimmed = handle.trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "");
  const body = trimmed.slice(0, 16) || "captain";
  return `@${body.toLowerCase()}`;
}

export function createRun(upgrades: Upgrades): RunState {
  const maxHull = platingStats(upgrades.plating).maxHull;
  return {
    unbankedGold: 0,
    cargo: 0,
    hull: maxHull,
    maxHull,
    gust: 18,
    startedAt: Date.now(),
    islandsLooted: [],
  };
}

export function cargoFull(run: RunState): boolean {
  return run.cargo >= CARGO_CAPACITY;
}

export function addLoot(run: RunState, gold: number, islandId: string): RunState {
  if (run.islandsLooted.includes(islandId) || cargoFull(run)) return run;
  return {
    ...run,
    unbankedGold: run.unbankedGold + gold,
    cargo: run.cargo + 1,
    islandsLooted: [...run.islandsLooted, islandId],
  };
}

export function bankRun(
  profile: CaptainProfile,
  run: RunState,
): { profile: CaptainProfile; run: RunState; bankedNow: number } {
  const bankedNow = run.unbankedGold;
  return {
    profile: {
      ...profile,
      bankedGold: profile.bankedGold + bankedNow,
      lifetimeBanked: profile.lifetimeBanked + bankedNow,
      voyagesCompleted: profile.voyagesCompleted + (bankedNow > 0 ? 1 : 0),
    },
    run: createRun(profile.upgrades),
    bankedNow,
  };
}

/** Sinking loses only unbanked gold from the current run. */
export function sinkRun(
  profile: CaptainProfile,
  run: RunState,
): { profile: CaptainProfile; run: RunState; lostGold: number } {
  return {
    profile: {
      ...profile,
      upgrades: { ...profile.upgrades },
      beacons: { ...profile.beacons },
    },
    run: createRun(profile.upgrades),
    lostGold: run.unbankedGold,
  };
}

export function applyHullDamage(run: RunState, amount: number): RunState {
  return { ...run, hull: Math.max(0, run.hull - amount) };
}

export function isSunk(run: RunState): boolean {
  return run.hull <= 0;
}

export function cargoTrim(cargo: number): { speed: number; turn: number } {
  const load = Math.max(0, Math.min(CARGO_CAPACITY, cargo));
  return {
    speed: 1 - load * 0.035,
    turn: 1 - load * 0.03,
  };
}

export function bountyTier(unbankedGold: number): "none" | "small" | "medium" | "crowned" {
  if (unbankedGold <= 0) return "none";
  if (unbankedGold < 400) return "small";
  if (unbankedGold < 900) return "medium";
  return "crowned";
}

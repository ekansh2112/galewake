import { STARTING_BANKED_GOLD } from "./constants";
import { defaultUnlockedShips, shipClassById, type ShipClassId } from "./ships";
import { defaultUpgrades, hullStats } from "./upgrades";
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
    shipClass: "sloop",
    unlockedShips: defaultUnlockedShips(),
  };
}

export function normalizeProfile(profile: CaptainProfile): CaptainProfile {
  const unlocked = profile.unlockedShips?.length ? profile.unlockedShips : defaultUnlockedShips();
  const shipClass = unlocked.includes(profile.shipClass) ? profile.shipClass : "sloop";
  return { ...profile, unlockedShips: unlocked, shipClass };
}

export function normalizeHandle(handle: string): string {
  const trimmed = handle.trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "");
  const body = trimmed.slice(0, 16) || "captain";
  return `@${body.toLowerCase()}`;
}

export function createRun(upgrades: Upgrades, shipClass: ShipClassId = "sloop"): RunState {
  const maxHull = hullStats(upgrades.plating).maxHull + shipClassById(shipClass).hearts;
  return {
    unbankedGold: 0,
    hull: maxHull,
    maxHull,
    startedAt: Date.now(),
    fortsRaided: 0,
    rivalsSunk: 0,
    contractsCompleted: 0,
    relicsCollected: 0,
  };
}

export function addGold(run: RunState, gold: number): RunState {
  return { ...run, unbankedGold: run.unbankedGold + Math.max(0, gold) };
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
    run: { ...run, unbankedGold: 0 },
    bankedNow,
  };
}

/** Sinking loses only unbanked gold from the current run. Banked gold stays safe. */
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
    run: createRun(profile.upgrades, profile.shipClass ?? "sloop"),
    lostGold: run.unbankedGold,
  };
}

export function applyHullDamage(run: RunState, amount: number): RunState {
  return { ...run, hull: Math.max(0, run.hull - amount) };
}

export function isSunk(run: RunState): boolean {
  return run.hull <= 0;
}

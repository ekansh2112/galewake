import { WAYPOINT_BONUS } from "./constants";
import { addLoot, cargoFull } from "./economy";
import type { BeaconRecord, CaptainProfile, Island, RunState } from "./types";

export interface ClaimResult {
  profile: CaptainProfile;
  run: RunState;
  firstCharted: boolean;
  chestGold: number;
  waypointBonus: number;
  plaque: string;
  alreadyLooted: boolean;
  cargoBlocked: boolean;
}

export function beaconCount(profile: CaptainProfile): number {
  return Object.keys(profile.beacons).length;
}

export function passiveBeaconIncome(profile: CaptainProfile): number {
  return beaconCount(profile) * WAYPOINT_BONUS;
}

export function claimIsland(
  profile: CaptainProfile,
  run: RunState,
  island: Island,
  seasonId: string,
  now: number = Date.now(),
): ClaimResult {
  const already = Boolean(profile.beacons[island.id]);
  const alreadyLooted = run.islandsLooted.includes(island.id);
  if (alreadyLooted) {
    return {
      profile,
      run,
      firstCharted: false,
      chestGold: 0,
      waypointBonus: 0,
      plaque: already ? `Beacon already flying for ${profile.handle}` : "",
      alreadyLooted: true,
      cargoBlocked: false,
    };
  }
  if (cargoFull(run)) {
    return {
      profile,
      run,
      firstCharted: false,
      chestGold: 0,
      waypointBonus: 0,
      plaque: "",
      alreadyLooted: false,
      cargoBlocked: true,
    };
  }

  const firstCharted = !already;
  const record: BeaconRecord = profile.beacons[island.id] ?? {
    islandId: island.id,
    firstCharted,
    plantedAt: now,
    waypointHits: 0,
  };
  const nextProfile: CaptainProfile = {
    ...profile,
    beacons: {
      ...profile.beacons,
      [island.id]: { ...record, firstCharted: record.firstCharted || firstCharted },
    },
  };
  const nextRun = addLoot(run, island.chestGold, island.id);
  const plaque = firstCharted
    ? `Plaque: ${profile.handle} · Voyage ${seasonId}`
    : `Charted earlier by a fellow captain`;

  return {
    profile: nextProfile,
    run: nextRun,
    firstCharted,
    chestGold: island.chestGold,
    waypointBonus: WAYPOINT_BONUS,
    plaque,
    alreadyLooted: false,
    cargoBlocked: false,
  };
}

export function creditWaypointPass(
  profile: CaptainProfile,
  islandId: string,
): CaptainProfile {
  const beacon = profile.beacons[islandId];
  if (!beacon) return profile;
  return {
    ...profile,
    bankedGold: profile.bankedGold + WAYPOINT_BONUS,
    beacons: {
      ...profile.beacons,
      [islandId]: { ...beacon, waypointHits: beacon.waypointHits + 1 },
    },
  };
}

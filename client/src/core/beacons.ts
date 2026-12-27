import { WAYPOINT_BONUS } from "./constants";
import type { CaptainProfile } from "./types";

export function beaconCount(profile: CaptainProfile): number {
  return Object.keys(profile.beacons).length;
}

export function passiveBeaconIncome(profile: CaptainProfile): number {
  return beaconCount(profile) * WAYPOINT_BONUS;
}

import { describe, expect, it } from "vitest";
import { claimIsland, creditWaypointPass, passiveBeaconIncome } from "../src/core/beacons";
import { createProfile, createRun } from "../src/core/economy";
import type { Island } from "../src/core/types";
import { WAYPOINT_BONUS } from "../src/core/constants";

const observatory: Island = {
  id: "brass_observatory:2:3",
  name: "Brass Observatory",
  biome: "brass_observatory",
  zone: 2,
  x: 1400,
  y: 200,
  radius: 78,
  chestGold: 250,
  lore: "Its golden astrolabe still spins.",
  landmarkIndex: 4,
  landmarkCount: 12,
};

describe("chart beacon rewards", () => {
  it("plants a first-charted beacon, fills cargo, and records the plaque", () => {
    const profile = createProfile("ekansh");
    const run = createRun(profile.upgrades);
    const claim = claimIsland(profile, run, observatory, "Voyage #14");
    expect(claim.firstCharted).toBe(true);
    expect(claim.chestGold).toBe(250);
    expect(claim.waypointBonus).toBe(WAYPOINT_BONUS);
    expect(claim.run.unbankedGold).toBe(250);
    expect(claim.run.cargo).toBe(1);
    expect(claim.profile.beacons[observatory.id]?.firstCharted).toBe(true);
    expect(claim.plaque).toContain("@ekansh");
    expect(passiveBeaconIncome(claim.profile)).toBe(WAYPOINT_BONUS);
  });

  it("does not pay the chest twice on the same run", () => {
    const profile = createProfile("kairo");
    const first = claimIsland(profile, createRun(profile.upgrades), observatory, "Voyage #14");
    const second = claimIsland(first.profile, first.run, observatory, "Voyage #14");
    expect(second.alreadyLooted).toBe(true);
    expect(second.run.unbankedGold).toBe(250);
    expect(second.chestGold).toBe(0);
  });

  it("pays a Waypoint Bonus when a captain passes their own beacon", () => {
    const profile = createProfile("tala");
    const claimed = claimIsland(profile, createRun(profile.upgrades), observatory, "Voyage #14");
    const after = creditWaypointPass(claimed.profile, observatory.id);
    expect(after.bankedGold).toBe(claimed.profile.bankedGold + WAYPOINT_BONUS);
    expect(after.beacons[observatory.id]?.waypointHits).toBe(1);
  });
});

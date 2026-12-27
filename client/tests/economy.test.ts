import { describe, expect, it } from "vitest";
import { addLoot, bankRun, createProfile, createRun, sinkRun } from "../src/core/economy";

describe("banking and sinking", () => {
  it("banks unbanked Gold at Home Port and clears the loot bag", () => {
    const profile = createProfile("ekansh");
    let run = createRun(profile.upgrades);
    run = addLoot(run, 250, "coral_atoll:1:0");
    run = addLoot(run, 180, "coral_atoll:1:1");
    const result = bankRun(profile, run);
    expect(result.bankedNow).toBe(430);
    expect(result.profile.bankedGold).toBe(profile.bankedGold + 430);
    expect(result.run.unbankedGold).toBe(0);
    expect(result.run.cargo).toBe(0);
  });

  it("loses only unbanked Gold when the cutter sinks", () => {
    const profile = {
      ...createProfile("mira"),
      bankedGold: 2480,
      upgrades: { wing: 3, vane: 2, astrolabe: 2, plating: 3 },
      beacons: {
        "brass_observatory:2:0": {
          islandId: "brass_observatory:2:0",
          firstCharted: true,
          plantedAt: 1,
          waypointHits: 2,
        },
      },
    };
    let run = createRun(profile.upgrades);
    run = addLoot(run, 640, "coral_atoll:2:1");
    const sunk = sinkRun(profile, run);
    expect(sunk.lostGold).toBe(640);
    expect(sunk.profile.bankedGold).toBe(2480);
    expect(sunk.profile.upgrades).toEqual(profile.upgrades);
    expect(sunk.profile.beacons).toEqual(profile.beacons);
    expect(sunk.run.unbankedGold).toBe(0);
    expect(sunk.run.hull).toBe(sunk.run.maxHull);
  });
});

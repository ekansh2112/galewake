import { describe, expect, it } from "vitest";
import { addGold, bankRun, createProfile, createRun, sinkRun } from "../src/core/economy";

describe("banking and sinking", () => {
  it("banks unbanked gold and leaves the hold empty", () => {
    const profile = createProfile("ekansh");
    let run = createRun(profile.upgrades);
    run = addGold(run, 250);
    run = addGold(run, 90);
    const result = bankRun(profile, run);
    expect(result.bankedNow).toBe(340);
    expect(result.profile.bankedGold).toBe(profile.bankedGold + 340);
    expect(result.run.unbankedGold).toBe(0);
  });

  it("loses only unbanked gold when the ship sinks", () => {
    const profile = { ...createProfile("mira"), bankedGold: 1420 };
    let run = createRun(profile.upgrades);
    run = addGold(run, 160);
    const sunk = sinkRun(profile, run);
    expect(sunk.lostGold).toBe(160);
    expect(sunk.profile.bankedGold).toBe(1420);
    expect(sunk.run.unbankedGold).toBe(0);
    expect(sunk.run.hull).toBe(sunk.run.maxHull);
  });
});

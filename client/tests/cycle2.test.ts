import { describe, expect, it } from "vitest";
import { chainMultiplier, nextChainContract } from "../src/core/chain";
import { comboLabel, comboMultiplier, nextCombo } from "../src/core/combo";
import { addGaleCharge, galeReady } from "../src/core/gale";
import { createProfile, createRun, normalizeProfile } from "../src/core/economy";
import { classVolleyCount, SHIP_CLASSES, unlockShip } from "../src/core/ships";
import { regionPalette } from "../src/core/archipelago";

describe("cycle 2 combo and gale", () => {
  it("ramps voyage combo multipliers across a 10s chain", () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(1.5);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(4)).toBe(3);
    expect(comboMultiplier(5)).toBe(4);
    expect(comboLabel(5)).toBe("×4 FEVER!");
    const first = nextCombo(0, 1000, 0);
    const second = nextCombo(first.streak, 2000, first.until);
    expect(second.streak).toBe(2);
  });

  it("fills gale charge in about 7 hits and reports ready at 100", () => {
    let charge = 0;
    for (let i = 0; i < 7; i += 1) charge = addGaleCharge(charge);
    expect(charge).toBeGreaterThanOrEqual(100);
    expect(galeReady(charge)).toBe(true);
  });
});

describe("cycle 2 ships and chain contracts", () => {
  it("unlocks Corsair Brig from banked gold and changes hull/volley", () => {
    const profile = createProfile("brig");
    expect(profile.bankedGold).toBeGreaterThanOrEqual(500);
    const unlocked = unlockShip("brig", profile.bankedGold, profile.unlockedShips);
    expect(unlocked).not.toBeNull();
    const run = createRun(profile.upgrades, "brig");
    const sloop = createRun(profile.upgrades, "sloop");
    expect(run.maxHull).toBe(sloop.maxHull + 1);
    expect(classVolleyCount("brig", false)).toBeGreaterThan(classVolleyCount("sloop", false));
    expect(SHIP_CLASSES.frigate.cost).toBe(1200);
  });

  it("normalizes missing ship fields on old profiles", () => {
    const profile = normalizeProfile({ ...createProfile("old"), shipClass: undefined as never, unlockedShips: undefined as never });
    expect(profile.shipClass).toBe("sloop");
    expect(profile.unlockedShips).toEqual(["sloop"]);
  });

  it("chains a deeper contract with 1.5x then 2.0x gold", () => {
    expect(chainMultiplier(1)).toBe(1.5);
    expect(chainMultiplier(2)).toBe(2);
    const next = nextChainContract("contract:redwake", 0);
    expect(next.id).toContain("chain:1");
    expect(next.reward).toBeGreaterThan(400);
  });
});

describe("cycle 2 region palettes", () => {
  it("uses sunlit turquoise and volcanic teal instead of muddy orange", () => {
    expect(regionPalette("sunlit_shallows").shallow.toLowerCase()).toBe("#1496b8");
    expect(regionPalette("ember_caldera").shallow.toLowerCase()).toBe("#2a6b78");
    expect(regionPalette("wreckers_graveyard").shallow.toLowerCase()).toBe("#1b6b68");
    expect(regionPalette("storm_belt").shallow.toLowerCase()).toBe("#16526e");
    expect(regionPalette("dreadspire_atoll").shallow.toLowerCase()).toBe("#174e5a");
  });
});

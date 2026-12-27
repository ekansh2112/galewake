import { describe, expect, it } from "vitest";
import {
  applyUpgrade,
  astrolabeStats,
  defaultUpgrades,
  platingStats,
  sunVaneStats,
  upgradeCost,
  wingStats,
} from "../src/core/upgrades";

describe("upgrade math", () => {
  it("raises cruise speed, mist radius, atlas range, and hull hearts with level", () => {
    expect(wingStats(5).cruiseSpeed).toBeGreaterThan(wingStats(1).cruiseSpeed);
    expect(wingStats(5).draftRadius).toBeGreaterThan(wingStats(1).draftRadius);
    expect(sunVaneStats(1).mistRadius).toBe(210);
    expect(sunVaneStats(4).mistRadius).toBeGreaterThan(sunVaneStats(1).mistRadius);
    expect(astrolabeStats(3).atlasRange).toBeGreaterThan(astrolabeStats(1).atlasRange);
    expect(platingStats(1).maxHull).toBe(3);
    expect(platingStats(5).maxHull).toBe(7);
    expect(platingStats(5).shoalDamage).toBeLessThan(platingStats(1).shoalDamage);
  });

  it("prices the next tier from the current level and refuses maxed modules", () => {
    expect(upgradeCost("wing", 3)).toBe(450);
    expect(upgradeCost("vane", 2)).toBe(320);
    expect(upgradeCost("astrolabe", 2)).toBe(500);
    expect(upgradeCost("plating", 3)).toBe(680);
    expect(upgradeCost("wing", 5)).toBeNull();
  });

  it("spends banked Gold only when the captain can afford the fitting", () => {
    const upgrades = defaultUpgrades();
    const ok = applyUpgrade(upgrades, "wing", 800);
    expect(ok).not.toBeNull();
    expect(ok?.upgrades.wing).toBe(2);
    expect(ok?.bankedGold).toBe(650);
    expect(applyUpgrade(upgrades, "astrolabe", 100)).toBeNull();
  });
});

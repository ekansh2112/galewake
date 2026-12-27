import { describe, expect, it } from "vitest";
import {
  applyUpgrade,
  cannonStats,
  defaultUpgrades,
  hullStats,
  magnetStats,
  sailStats,
  upgradeCost,
  upgradePreview,
} from "../src/core/upgrades";

describe("upgrade math", () => {
  it("matches the shipyard before and after bars", () => {
    expect(hullStats(2).maxHull).toBe(5);
    expect(hullStats(3).maxHull).toBe(6);
    expect(cannonStats(2).damage).toBe(24);
    expect(cannonStats(3).damage).toBe(32);
    expect(sailStats(1).knots).toBe(22);
    expect(sailStats(2).knots).toBe(25);
    expect(magnetStats(1).range).toBeCloseTo(4.0);
    expect(magnetStats(2).range).toBeCloseTo(5.0);
    expect(upgradePreview("plating", 2).fromLabel).toBe("5 ♥");
    expect(upgradePreview("plating", 2).toLabel).toBe("6 ♥");
  });

  it("prices the next tier from the live harbor rules", () => {
    expect(upgradeCost("wing", 3)).toBe(450);
    expect(upgradeCost("vane", 2)).toBe(320);
    expect(upgradeCost("astrolabe", 2)).toBe(500);
    expect(upgradeCost("plating", 3)).toBe(680);
    expect(upgradeCost("wing", 5)).toBeNull();
  });

  it("spends banked gold only when the captain can afford the fitting", () => {
    const upgrades = defaultUpgrades();
    const ok = applyUpgrade(upgrades, "wing", 800);
    expect(ok?.upgrades.wing).toBe(2);
    expect(ok?.bankedGold).toBe(650);
    expect(applyUpgrade(upgrades, "astrolabe", 100)).toBeNull();
  });
});

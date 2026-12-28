import { describe, expect, it } from "vitest";
import {
  canPurchaseUpgrade,
  createStartingUpgrades,
  deriveStats,
  purchaseUpgrade,
  upgradeCost,
} from "../src/core/upgrades";
import { MAX_UPGRADE_LEVEL } from "../src/core/types";

describe("upgrades", () => {
  it("derives stronger sailing and combat stats as levels rise", () => {
    const base = deriveStats(createStartingUpgrades());
    const upgraded = deriveStats({
      hull: 2,
      "sail-speed": 3,
      "cutlass-edge": 1,
      "max-hearts": 2,
      cannon: 2,
    });
    expect(upgraded.maxHull).toBeGreaterThan(base.maxHull);
    expect(upgraded.sailSpeed).toBeGreaterThan(base.sailSpeed);
    expect(upgraded.cutlassDamage).toBeGreaterThan(base.cutlassDamage);
    expect(upgraded.cannonDamage).toBeGreaterThan(base.cannonDamage);
    expect(upgraded.maxHearts).toBe(base.maxHearts + 2);
  });

  it("raises dock prices with Armada Heat and spends gold on purchase", () => {
    const cheap = upgradeCost("hull", 0, 0);
    const hot = upgradeCost("hull", 0, 3);
    expect(hot).toBeGreaterThan(cheap);
    const bought = purchaseUpgrade({
      upgrades: createStartingUpgrades(),
      upgradeId: "sail-speed",
      gold: 200,
      heat: 0,
    });
    expect(bought.upgrades["sail-speed"]).toBe(1);
    expect(bought.gold).toBe(200 - bought.cost);
  });

  it("rejects purchases without gold or past max level", () => {
    expect(
      canPurchaseUpgrade({
        upgrades: createStartingUpgrades(),
        upgradeId: "max-hearts",
        gold: 1,
        heat: 0,
      }).ok,
    ).toBe(false);

    const maxed = {
      ...createStartingUpgrades(),
      hull: MAX_UPGRADE_LEVEL,
    };
    expect(
      canPurchaseUpgrade({
        upgrades: maxed,
        upgradeId: "hull",
        gold: 9999,
        heat: 0,
      }).reason,
    ).toBe("max-level");
    expect(() =>
      purchaseUpgrade({
        upgrades: maxed,
        upgradeId: "hull",
        gold: 9999,
        heat: 0,
      }),
    ).toThrow();
  });
});

import { describe, expect, it } from "vitest";
import {
  applyBossDamage,
  applyIFrames,
  computeDamage,
  computeKnockback,
  createBossRuntime,
  createRng,
  nearestClaimedDock,
  phaseIndexForHp,
  salvageAfterDefeat,
  slashHitsTarget,
} from "../src/core/combatMath";
import { dockPoint, getBoss, getIsland } from "../src/core/worldData";
import { deriveStats, createStartingUpgrades } from "../src/core/upgrades";

describe("combatMath", () => {
  it("rolls deterministic damage and honors i-frames", () => {
    const rngA = createRng(42);
    const rngB = createRng(42);
    const request = {
      attackerDamage: 12,
      defenderArmor: 2,
      critChance: 0.5,
      critMultiplier: 1.75,
      nowMs: 1000,
      invulnerableUntil: 0,
    };
    const a = computeDamage({ ...request, rng: rngA });
    const b = computeDamage({ ...request, rng: rngB });
    expect(a).toEqual(b);
    expect(a.applied).toBe(true);
    expect(a.damage).toBeGreaterThan(0);

    const blocked = computeDamage({
      ...request,
      rng: createRng(1),
      nowMs: 100,
      invulnerableUntil: applyIFrames(0, 700),
    });
    expect(blocked.applied).toBe(false);
    expect(blocked.reason).toBe("iframe");
  });

  it("hits targets in the slash arc and ignores foes behind the captain", () => {
    expect(slashHitsTarget({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 40, y: 4 }, 62)).toBe(true);
    expect(slashHitsTarget({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -40, y: 0 }, 62)).toBe(false);
  });

  it("computes knockback away from the attacker", () => {
    const kb = computeKnockback({ x: 0, y: 0 }, { x: 10, y: 0 }, 20);
    expect(kb.vx).toBeCloseTo(20);
    expect(kb.vy).toBeCloseTo(0);
  });

  it("advances boss phases at HP thresholds and marks defeat", () => {
    const boss = getBoss("harbor-reeve");
    let runtime = createBossRuntime(boss);
    expect(phaseIndexForHp(boss, boss.maxHp)).toBe(0);
    expect(phaseIndexForHp(boss, Math.ceil(boss.maxHp * 0.5))).toBe(1);
    const toPhase2 = applyBossDamage(boss, runtime, Math.ceil(boss.maxHp * 0.5));
    expect(toPhase2.phaseChanged).toBe(true);
    expect(toPhase2.runtime.phaseIndex).toBeGreaterThanOrEqual(1);
    runtime = toPhase2.runtime;
    const finish = applyBossDamage(boss, runtime, runtime.hp);
    expect(finish.defeated).toBe(true);
    expect(finish.runtime.hp).toBe(0);
    expect(finish.runtime.phaseIndex).toBe(2);
  });

  it("salvages to the nearest claimed dock, charges a repair fee, and keeps progress intact", () => {
    const glass = getIsland("glassreef").position;
    expect(nearestClaimedDock(glass, ["lantern-quay", "cinder-shoals"])).toBe(
      "cinder-shoals",
    );
    const stats = deriveStats(createStartingUpgrades());
    const salvage = salvageAfterDefeat({
      position: glass,
      claimedDockIds: ["lantern-quay", "cinder-shoals"],
      gold: 80,
      heat: 2,
      maxHearts: stats.maxHearts,
    });
    expect(salvage.dockId).toBe("cinder-shoals");
    expect(salvage.repairFee).toBeGreaterThan(0);
    expect(salvage.goldAfter).toBe(80 - salvage.repairFee);
    expect(salvage.heartsRestored).toBe(stats.maxHearts);
    expect(salvage.position).toEqual(dockPoint(getIsland("cinder-shoals")));
  });
});

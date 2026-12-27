import { describe, expect, it } from "vitest";
import { SPAWN_SHIELD_MS } from "../src/core/constants";
import { canTakeDamage, grantSpawnShield, spawnShieldActive, spawnShieldRemaining } from "../src/core/shield";

describe("3s spawn shield", () => {
  it("lasts three seconds after launch or respawn", () => {
    const until = grantSpawnShield(1000);
    expect(until).toBe(1000 + SPAWN_SHIELD_MS);
    expect(spawnShieldActive(1000, until)).toBe(true);
    expect(spawnShieldActive(3999, until)).toBe(true);
    expect(spawnShieldActive(4000, until)).toBe(false);
    expect(spawnShieldRemaining(2500, until)).toBe(1500);
  });

  it("blocks damage while the shield or i-frames are up", () => {
    expect(canTakeDamage(1200, 4000, 0)).toBe(false);
    expect(canTakeDamage(4200, 4000, 5000)).toBe(false);
    expect(canTakeDamage(5200, 4000, 5000)).toBe(true);
  });
});

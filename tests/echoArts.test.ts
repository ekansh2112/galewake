import { describe, expect, it } from "vitest";
import {
  activateEchoArt,
  addCharge,
  canActivate,
  createEmptyEchoLoadout,
  echoArtForBoss,
  equipEchoArt,
  tickCooldowns,
  unlockEchoArt,
} from "../src/core/echoArts";
import { ECHO_SOCKET_CAP } from "../src/core/types";

describe("echoArts", () => {
  it("unlocks arts from bosses and enforces the two-socket cap", () => {
    expect(ECHO_SOCKET_CAP).toBe(2);
    let loadout = createEmptyEchoLoadout();
    loadout = unlockEchoArt(loadout, "tempest-blade");
    loadout = unlockEchoArt(loadout, "cinderwake");
    loadout = unlockEchoArt(loadout, "tidebreaker");
    loadout = equipEchoArt(loadout, "tempest-blade", 0);
    loadout = equipEchoArt(loadout, "cinderwake", 1);
    expect(loadout.sockets).toEqual(["tempest-blade", "cinderwake"]);
    expect(() => equipEchoArt(loadout, "tidebreaker", 2 as 0)).toThrow(/socket/i);
    loadout = equipEchoArt(loadout, "tidebreaker", 0);
    expect(loadout.sockets[0]).toBe("tidebreaker");
    expect(loadout.sockets.filter(Boolean)).toHaveLength(2);
  });

  it("rejects locked arts and duplicate sockets", () => {
    let loadout = createEmptyEchoLoadout();
    expect(() => equipEchoArt(loadout, "ash-shadow", 0)).toThrow(/not unlocked/);
    loadout = unlockEchoArt(loadout, "tempest-blade");
    loadout = equipEchoArt(loadout, "tempest-blade", 0);
    expect(() => equipEchoArt(loadout, "tempest-blade", 1)).toThrow(/already socketed/);
  });

  it("builds charge, respects cooldowns, and returns sea vs foot effects", () => {
    let loadout = unlockEchoArt(createEmptyEchoLoadout(), "tempest-blade");
    loadout = equipEchoArt(loadout, "tempest-blade", 0);
    expect(canActivate(loadout, "tempest-blade")).toBe(false);
    for (let i = 0; i < 8; i += 1) {
      loadout = addCharge(loadout, "tempest-blade");
    }
    expect(canActivate(loadout, "tempest-blade")).toBe(true);
    const sea = activateEchoArt(loadout, "tempest-blade", "sea");
    expect(sea.effect.radius).toBeGreaterThan(50);
    expect(canActivate(sea.loadout, "tempest-blade")).toBe(false);
    const cooled = tickCooldowns(sea.loadout, 8000);
    expect(cooled.cooldownRemainingMs["tempest-blade"]).toBe(0);

    let footReady = unlockEchoArt(createEmptyEchoLoadout(), "tempest-blade");
    footReady = equipEchoArt(footReady, "tempest-blade", 0);
    footReady = addCharge(footReady, "tempest-blade", 100);
    const foot = activateEchoArt(footReady, "tempest-blade", "foot");
    expect(foot.effect.radius).toBeLessThan(sea.effect.radius);
  });

  it("maps island bosses onto Echo Art unlocks", () => {
    expect(echoArtForBoss("harbor-reeve")).toBe("tempest-blade");
    expect(echoArtForBoss("kiln-colossus")).toBe("cinderwake");
    expect(echoArtForBoss("glass-tide-maw")).toBe("tidebreaker");
    expect(echoArtForBoss("mire-cantor")).toBe("ash-shadow");
    expect(echoArtForBoss("admiral-veyra")).toBeUndefined();
  });
});

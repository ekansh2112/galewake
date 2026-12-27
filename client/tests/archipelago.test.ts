import { describe, expect, it } from "vitest";
import { buildArchipelago, clampToWorld, fortPayout, regionAt, REGIONS, worldHasNoBounds } from "../src/core/archipelago";
import { harborContracts, noteRelic, noteSiege, startContract } from "../src/core/contracts";
import { applyCannonHit, applyHeartHit } from "../src/core/damage";
import { applyGoldMultiplier, timeOfDay } from "../src/core/daynight";
import { applyPerk, draftPerks, emptyPerks, volleyCount } from "../src/core/perks";
import { honestOnlineCount, onlineLabel, titleLiveLabel } from "../src/core/presence";
import {
  captainStillSunk,
  emptyVoyageMemory,
  fortStillConquered,
  lootStillCollected,
  rememberCollected,
  rememberConquered,
  rememberSunk,
} from "../src/core/voyage";
import { cannonStats } from "../src/core/upgrades";
import { fortReward } from "../src/core/forts";

describe("handcrafted 5-region archipelago", () => {
  it("builds five distinct named regions with landmarks and no repeating chunks", () => {
    const world = buildArchipelago();
    expect(REGIONS).toHaveLength(5);
    expect(new Set(REGIONS.map((region) => region.name)).size).toBe(5);
    expect(regionAt(20, 20).name).toBe("Sunlit Shallows");
    expect(regionAt(640, -640).name).toBe("Ember Caldera");
    expect(regionAt(-640, -640).name).toBe("Wreckers' Graveyard");
    expect(regionAt(-640, 640).name).toBe("Storm Belt");
    expect(regionAt(640, 640).name).toBe("Dreadspire Atoll");
    expect(world.landmarks.some((mark) => mark.name.includes("Caldera"))).toBe(true);
    expect(world.forts).toHaveLength(5);
    expect(worldHasNoBounds()).toBe(false);
    expect(clampToWorld({ x: 4000, y: -4000 })).toEqual({ x: 1176, y: -1176 });
  });

  it("keeps map fort rewards aligned with gameplay payouts", () => {
    const world = buildArchipelago();
    for (const fort of world.forts) {
      expect(fort.vaultGold).toBe(fortPayout(fort.stars));
      expect(fortReward(fort)).toBe(fort.vaultGold);
    }
  });
});

describe("cannon damage scaling", () => {
  it("removes more HP at cannon Lv 2 than Lv 1", () => {
    const lv1 = cannonStats(1).damage;
    const lv2 = cannonStats(2).damage;
    expect(lv2).toBeGreaterThan(lv1);
    const afterLv1 = applyCannonHit(96, lv1);
    const afterLv2 = applyCannonHit(96, lv2);
    expect(afterLv1.removed).toBe(lv1);
    expect(afterLv2.removed).toBe(lv2);
    expect(afterLv2.hp).toBeLessThan(afterLv1.hp);
  });

  it("matches player floating numbers to hearts removed", () => {
    expect(applyHeartHit(4, 1)).toEqual({ hull: 3, removed: 1, sunk: false });
  });
});

describe("perks, contracts, and day/night", () => {
  it("drafts three unique perks and twin broadside adds a shot", () => {
    const draft = draftPerks([], () => 0.2);
    expect(draft).toHaveLength(3);
    expect(new Set(draft.map((perk) => perk.id)).size).toBe(3);
    const owned = applyPerk(emptyPerks(), "twin_broadside");
    expect(volleyCount(owned)).toBe(4);
  });

  it("completes siege and salvage contracts from real progress", () => {
    const [bounty, siege, salvage] = harborContracts();
    expect(bounty?.reward).toBeGreaterThan(200);
    const siegeDone = noteSiege(startContract(siege!), "fort:storm");
    expect(siegeDone.complete).toBe(true);
    let relics = startContract(salvage!);
    relics = noteRelic(relics, "wreckers_graveyard");
    relics = noteRelic(relics, "wreckers_graveyard");
    relics = noteRelic(relics, "wreckers_graveyard");
    expect(relics.complete).toBe(true);
  });

  it("raises gold multipliers from day to dusk to night", () => {
    expect(timeOfDay(10_000).multiplier).toBe(1);
    expect(timeOfDay(180_000).multiplier).toBe(1.5);
    expect(timeOfDay(320_000).multiplier).toBe(2);
    expect(applyGoldMultiplier(100, 320_000)).toBe(200);
  });

  it("keeps region water colors distinct after dusk mixing", async () => {
    const { mixPalette } = await import("../src/core/daynight");
    const dusk = timeOfDay(180_000);
    const ember = mixPalette("#c2410c", dusk.shallow, 0.38);
    const wreck = mixPalette("#3f3f46", dusk.shallow, 0.38);
    expect(ember).not.toBe(wreck);
    expect(ember).not.toBe(dusk.shallow);
  });
});

describe("voyage persistence", () => {
  it("keeps conquered forts, collected relics, and sunk captains after sailing away", () => {
    let memory = emptyVoyageMemory();
    memory = rememberConquered(memory, "fort:shoal");
    memory = rememberCollected(memory, "relic:wreck-1");
    memory = rememberSunk(memory, "npc:redwake");
    expect(fortStillConquered(memory, "fort:shoal")).toBe(true);
    expect(lootStillCollected(memory, "relic:wreck-1")).toBe(true);
    expect(captainStillSunk(memory, "npc:redwake")).toBe(true);
    expect(fortStillConquered(memory, "fort:ember")).toBe(false);
  });
});

describe("honest presence labels", () => {
  it("never inflates a solo sea to 142", () => {
    expect(honestOnlineCount(0, false)).toBe(0);
    expect(honestOnlineCount(1, true)).toBe(1);
    expect(honestOnlineCount(2, true)).toBe(2);
    expect(titleLiveLabel(1)).toContain("1 online (you)");
    expect(onlineLabel(1)).toBe("1 online (you)");
    expect(onlineLabel(2)).toBe("2 online");
    expect(titleLiveLabel(1)).not.toContain("142");
  });

  it("briefs every contract with objective, how to win, and reward", () => {
    for (const contract of harborContracts()) {
      expect(contract.objective.length).toBeGreaterThan(12);
      expect(contract.howTo.length).toBeGreaterThan(12);
      expect(contract.reward).toBeGreaterThan(200);
    }
    const galehold = buildArchipelago().forts.find((fort) => fort.id === "fort:storm");
    expect(galehold?.kegs).toHaveLength(3);
  });
});

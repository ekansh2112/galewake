import { describe, expect, it } from "vitest";
import { displayHandle, emoteByKey, EMOTES } from "../src/core/emotes";
import { containsRawPerkKey, shouldShowBeacon, shouldShowBossBar, targetOnScreen } from "../src/core/hud";
import { perkById, perkPillLabel, PERK_POOL } from "../src/core/perks";
import { distToSegment, streamMidpoint, WIND_BOOST, WIND_STREAMS, windBoostAt, windStreamAt } from "../src/core/wind";
import { buildArchipelago } from "../src/core/archipelago";

describe("cycle 3 HUD gating and perk labels", () => {
  it("never exposes raw snake_case perk keys in player-facing labels", () => {
    for (const perk of PERK_POOL) {
      expect(containsRawPerkKey(perkPillLabel(perk.id))).toBe(false);
      expect(perkById(perk.id).name.includes("_")).toBe(false);
    }
    expect(perkPillLabel("powder_kegs")).toBe("🛢️ Powder Kegs");
  });

  it("hides the directional beacon near or on top of the contract target", () => {
    expect(shouldShowBeacon({ dist: 0, onScreen: true })).toBe(false);
    expect(shouldShowBeacon({ dist: 40, onScreen: true })).toBe(false);
    expect(shouldShowBeacon({ dist: 90, onScreen: false })).toBe(false);
    expect(shouldShowBeacon({ dist: 136, onScreen: true })).toBe(false);
    expect(shouldShowBeacon({ dist: 420, onScreen: true })).toBe(false);
    expect(shouldShowBeacon({ dist: 420, onScreen: false })).toBe(true);
    expect(targetOnScreen(200, 200, 1280, 720)).toBe(true);
    expect(targetOnScreen(-40, 200, 1280, 720)).toBe(true);
    expect(targetOnScreen(-90, 200, 1280, 720)).toBe(false);
  });

  it("gates the boss HP bar until the player is nearby or engaged", () => {
    expect(shouldShowBossBar({ dist: 861, engaged: false })).toBe(false);
    expect(shouldShowBossBar({ dist: 250, engaged: false })).toBe(false);
    expect(shouldShowBossBar({ dist: 180, engaged: false })).toBe(true);
    expect(shouldShowBossBar({ dist: 400, engaged: true })).toBe(true);
  });
});

describe("cycle 3 wind streams and emotes", () => {
  it("places 4–5 wind streams that boost speed by 55%", () => {
    const world = buildArchipelago();
    expect(world.windStreams.length).toBeGreaterThanOrEqual(4);
    expect(world.windStreams.length).toBeLessThanOrEqual(5);
    expect(WIND_BOOST).toBe(1.55);
    const ember = WIND_STREAMS[0]!;
    const mid = streamMidpoint(ember);
    expect(windStreamAt(mid.x, mid.y)?.id).toBe("wind:ember");
    expect(windBoostAt(mid.x, mid.y)).toBe(1.55);
    expect(windBoostAt(0, 0)).toBe(1);
    expect(distToSegment(mid.x, mid.y, ember)).toBeLessThan(1);
  });

  it("maps quick emotes and @handles", () => {
    expect(EMOTES.map((emote) => emote.text)).toEqual(["Ahoy!", "Follow!", "Attack!"]);
    expect(emoteByKey("1")?.text).toBe("Ahoy!");
    expect(displayHandle("mira")).toBe("@mira");
    expect(displayHandle("@tala")).toBe("@tala");
  });
});

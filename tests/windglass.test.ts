import { describe, expect, it } from "vitest";
import {
  claimTarget,
  collectRumor,
  createEmptyRumorProgress,
  readNeedle,
  readWindglass,
} from "../src/core/windglass";
import { getIsland } from "../src/core/worldData";

describe("windglass", () => {
  const quay = getIsland("lantern-quay").position;

  it("reads gold, crimson, and cyan needles toward unclaimed targets", () => {
    const reading = readWindglass(quay, createEmptyRumorProgress(), 0);
    expect(reading.gold.kind).toBe("trade-bell");
    expect(reading.crimson.kind).toBe("danger-flare");
    expect(reading.cyan.kind).toBe("relic-hum");
    expect(reading.gold.targetId).toBeTruthy();
    expect(reading.crimson.targetId).toBeTruthy();
    expect(reading.cyan.targetId).toBeTruthy();
  });

  it("wobbles unconfirmed needles and locks after a rumor is collected", () => {
    let progress = createEmptyRumorProgress();
    const unconfirmed = readNeedle("crimson", quay, progress, 1200);
    expect(unconfirmed.confirmed).toBe(false);
    expect(Math.abs(unconfirmed.wobbleRad)).toBeGreaterThan(0);

    progress = collectRumor(progress, "rumor-lq-cinder-flare");
    const confirmed = readNeedle("crimson", quay, progress, 1200);
    expect(confirmed.confirmed).toBe(true);
    expect(confirmed.locked).toBe(true);
    expect(confirmed.wobbleRad).toBe(0);
    expect(confirmed.targetId).toBe("cinder-shoals-danger");
  });

  it("filters claimed targets so needles retarget", () => {
    let progress = createEmptyRumorProgress();
    const first = readNeedle("gold", quay, progress, 0);
    expect(first.targetId).toBe("lantern-quay-trade");
    progress = claimTarget(progress, "lantern-quay-trade");
    const next = readNeedle("gold", quay, progress, 0);
    expect(next.targetId).not.toBe("lantern-quay-trade");
    expect(next.targetId).toBeTruthy();
  });

  it("returns an empty reading when every target of a needle is claimed", () => {
    let progress = createEmptyRumorProgress();
    for (const islandId of [
      "lantern-quay",
      "cinder-shoals",
      "bellmarket",
      "glassreef",
      "mirelight-mangrove",
      "iron-spire",
    ] as const) {
      for (const target of getIsland(islandId).targets) {
        if (target.needle === "cyan") {
          progress = claimTarget(progress, target.id);
        }
      }
    }
    const cyan = readNeedle("cyan", quay, progress, 0);
    expect(cyan.targetId).toBeNull();
    expect(cyan.distance).toBeNull();
  });
});

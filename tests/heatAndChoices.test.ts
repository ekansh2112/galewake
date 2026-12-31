import { describe, expect, it } from "vitest";
import {
  adjustedPrice,
  applyChoice,
  applyHeatDelta,
  HEAT_SEARCH_MS,
  decayHeatOverTime,
  heatBribeCost,
  heatPhase,
  evaluateEnding,
  heatModifiers,
  islandMarineCount,
  marineHitPoints,
} from "../src/core/heatAndChoices";
import type { ChoiceRecord, HeatLevel } from "../src/core/types";

function record(
  stance: ChoiceRecord["stance"],
  choiceId: string,
): ChoiceRecord {
  return {
    choiceId,
    optionId: stance,
    islandId: "lantern-quay",
    stance,
    heatDelta: 0,
    at: 0,
  };
}

describe("heatAndChoices", () => {
  it("clamps heat between 0 and 3 and scales dock modifiers", () => {
    expect(applyHeatDelta(0, -1)).toBe(0);
    expect(applyHeatDelta(3, 1)).toBe(3);
    expect(applyHeatDelta(1, 1)).toBe(2);

    const heats: HeatLevel[] = [0, 1, 2, 3];
    const prices = heats.map((heat) => heatModifiers(heat).priceMultiplier);
    const patrols = heats.map((heat) => heatModifiers(heat).patrolDensity);
    const bounties = heats.map((heat) => heatModifiers(heat).bountyHunterChance);
    expect(prices).toEqual([1, 1.15, 1.35, 1.6]);
    expect(patrols[3]).toBeGreaterThan(patrols[0] ?? 0);
    expect(bounties[0]).toBe(0);
    expect(bounties[3]).toBeGreaterThan(bounties[1] ?? 0);
    expect(adjustedPrice(40, 3)).toBeGreaterThan(adjustedPrice(40, 0));
  });

  it("escalates marine patrols with Heat and decays Heat after a quiet stretch", () => {
    expect(islandMarineCount(1, 0)).toBe(3);
    expect(islandMarineCount(1, 3)).toBe(6);
    expect(marineHitPoints(1, 3)).toBeGreaterThan(marineHitPoints(1, 0));

    const seen = decayHeatOverTime(2, 4000, 2000, true);
    expect(seen).toEqual({ heat: 2, quietMs: 0 });

    const waiting = decayHeatOverTime(2, 4000, 2000, false);
    expect(waiting).toEqual({ heat: 2, quietMs: 6000 });

    // Heat 2 searches for 9 s, then cools for 30 s before it drops a level.
    expect(decayHeatOverTime(2, 37000, 1500, false).heat).toBe(2);
    expect(decayHeatOverTime(2, 38000, 1500, false)).toEqual({ heat: 1, quietMs: 0 });
  });

  it("never cools Heat 3 on its own and blinks while the Armada searches", () => {
    expect(decayHeatOverTime(3, 10 * 60_000, 1000, false).heat).toBe(3);
    expect(heatPhase(0, 0, false)).toBe("calm");
    expect(heatPhase(2, 0, true)).toBe("pursuit");
    expect(heatPhase(2, HEAT_SEARCH_MS[2] - 1, false)).toBe("search");
    expect(heatPhase(2, HEAT_SEARCH_MS[2] + 1, false)).toBe("cooling");
    expect(heatPhase(3, HEAT_SEARCH_MS[3] + 1, false)).toBe("wanted");
    expect(heatBribeCost(2)).toBeGreaterThan(heatBribeCost(1));
  });

  it("applies town aid, smuggling, and broker choices", () => {
    const aid = applyChoice({
      heat: 1,
      gold: 120,
      choices: [],
      choiceId: "lq-rebuild",
      optionId: "aid",
      nowMs: 10,
    });
    expect(aid.heat).toBe(0);
    expect(aid.gold).toBe(90);

    const smuggle = applyChoice({
      heat: 1,
      gold: 120,
      choices: [],
      choiceId: "lq-rebuild",
      optionId: "smuggle",
      nowMs: 11,
    });
    expect(smuggle.heat).toBe(2);
    expect(smuggle.gold).toBe(175);
  });

  it("rejects a repeated choice and unpaid aid", () => {
    const first = applyChoice({
      heat: 0,
      gold: 120,
      choices: [],
      choiceId: "lq-rebuild",
      optionId: "aid",
      nowMs: 1,
    });
    expect(() =>
      applyChoice({
        heat: first.heat,
        gold: first.gold,
        choices: first.choices,
        choiceId: "lq-rebuild",
        optionId: "smuggle",
        nowMs: 2,
      }),
    ).toThrow(/already been resolved/);
    expect(() =>
      applyChoice({
        heat: 0,
        gold: 5,
        choices: [],
        choiceId: "lq-rebuild",
        optionId: "aid",
        nowMs: 3,
      }),
    ).toThrow(/Not enough gold/);
  });

  it("evaluates Liberator, Corsair, and Broker endings after Veyra falls", () => {
    expect(
      evaluateEnding({ admiralDefeated: false, heat: 0, choices: [] }),
    ).toBeNull();

    expect(
      evaluateEnding({
        admiralDefeated: true,
        heat: 0,
        choices: [record("aid", "a"), record("aid", "b")],
      }),
    ).toBe("liberator");

    expect(
      evaluateEnding({
        admiralDefeated: true,
        heat: 3,
        choices: [record("raid", "a"), record("smuggle", "b")],
      }),
    ).toBe("corsair");

    expect(
      evaluateEnding({
        admiralDefeated: true,
        heat: 1,
        choices: [record("broker", "a"), record("broker", "b"), record("aid", "c")],
      }),
    ).toBe("broker");
  });
});

import { describe, expect, it } from "vitest";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";
import { arrivalHeat, bountyTier, heatCoolMultiplier } from "../src/core/bounty";
import { HEAT_COOL_MS, HEAT_SEARCH_MS, decayHeatOverTime } from "../src/core/heatAndChoices";

function session(): GameSession {
  const s = new GameSession(new SaveStore(new MemoryAdapter()), 7);
  s.startNewVoyage(1000);
  return s;
}

describe("bounty", () => {
  it("grows with witnessed crimes only and survives Heat cooling", () => {
    const s = session();
    s.reportCrime("major", false);
    expect(s.bounty).toBe(0);
    s.reportCrime("major", true);
    s.noteArmadaLoss("marineDown");
    expect(s.bounty).toBeGreaterThan(40);
    const before = s.bounty;
    for (let i = 0; i < 2000; i += 1) s.tick(100);
    expect(s.snapshot.heat).toBe(0);
    expect(s.bounty).toBe(before);
  });

  it("tiers slow Heat cooling and alert garrisons on arrival", () => {
    expect(bountyTier(0)).toBe(0);
    expect(bountyTier(100)).toBe(1);
    expect(bountyTier(450)).toBe(3);
    const cool = HEAT_SEARCH_MS[1] + HEAT_COOL_MS[1] + 10;
    expect(decayHeatOverTime(1, 0, cool, false).heat).toBe(0);
    expect(decayHeatOverTime(1, 0, cool, false, heatCoolMultiplier(2)).heat).toBe(1);
    expect(arrivalHeat(2, false)).toBe(1);
    expect(arrivalHeat(3, true)).toBe(0);
    const s = session();
    s.addBounty(300);
    expect(s.arriveAtIsland("cinder-shoals")).toBe(true);
    expect(s.snapshot.heat).toBe(1);
  });

  it("is paid off with gold and eased by lying low", () => {
    const s = session();
    s.addBounty(200);
    s.layLow();
    expect(s.bounty).toBe(150);
    const gold = s.snapshot.gold;
    const paid = s.payBounty();
    expect(paid).toBe(Math.min(gold, 150));
    expect(s.bounty).toBe(150 - paid);
  });
});

describe("autosave", () => {
  it("keeps changes made while a save is still being written", async () => {
    let release: () => void = () => {};
    const adapter = new MemoryAdapter();
    const slow = Object.assign(Object.create(Object.getPrototypeOf(adapter)), adapter, {
      set: (key: string, value: string) =>
        new Promise<void>((resolve) => {
          release = () => {
            void adapter.set(key, value).then(resolve);
          };
        }),
    });
    const session = new GameSession(new SaveStore(slow), 4);
    session.startNewVoyage(10);
    const pending = session.autosave();
    session.addGold(55);
    session.addBounty(120);
    release();
    await pending;
    expect(session.snapshot.gold).toBe(175);
    expect(session.bounty).toBe(120);
  });
});

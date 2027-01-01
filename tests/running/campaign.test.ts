import { describe, expect, it } from "vitest";
import { DEBT, YARD, buy, finishNight, newCampaign, payFor, sail, type Ending } from "../../src/running/core/campaign.ts";
import { STRAIT } from "../../src/running/core/nights.ts";

const night = (over: Partial<Ending> = {}): Ending => ({ cargo: "crude", seized: false, pay: 42_000, photos: 0, heat: 0, cloudsUsed: 0, ghostsUsed: 0, exitX: 950, ...over });

describe("money", () => {
  it("pays a bonus for a clean night, takes a cut per photo, and nothing when seized", () => {
    expect(finishNight(newCampaign(), night()).paid).toBe(48_300);
    expect(finishNight(newCampaign(), night({ photos: 2 })).paid).toBe(29_400);
    expect(finishNight(newCampaign(), night({ photos: 9 })).paid).toBe(16_800);
    expect(finishNight(newCampaign(), night({ seized: true })).paid).toBe(0);
  });

  it("pays less for the same cargo twice, and for a smaller hold", () => {
    const c = newCampaign();
    finishNight(c, night());
    expect(payFor(c, "crude")).toBe(31_500);
    expect(payFor(c, "crates")).toBe(62_000);
    c.tank = true;
    expect(payFor(c, "crates")).toBe(54_600);
  });

  it("can't pay the debt with crude oil alone, but can by mixing cargo", () => {
    const run = (cargo: readonly ("crude" | "crates")[]): number => {
      const c = newCampaign();
      for (let i = 0; i < STRAIT.length; i += 1) finishNight(c, night({ cargo: cargo[i % cargo.length]!, pay: payFor(c, cargo[i % cargo.length]!) }));
      return c.money;
    };
    expect(run(["crude"])).toBeLessThan(DEBT);
    expect(run(["crude", "crates"])).toBeGreaterThan(DEBT);
  });
});

describe("the shipyard", () => {
  it("sells each fitting once, only when you can pay", () => {
    const c = newCampaign();
    expect(buy(c, "engine")).toBe(false);
    c.money = 100_000;
    expect(buy(c, "engine")).toBe(true);
    expect(buy(c, "engine")).toBe(false);
    expect(c.money).toBe(100_000 - YARD.engine.cost);
    expect(sail(c, "crude").speed).toBeGreaterThan(sail(newCampaign(), "crude").speed);
  });
});

describe("Captain Renn", () => {
  it("arrives, learns one habit at a time, and waits where you left the lane", () => {
    const c = newCampaign();
    expect(finishNight(c, night()).lesson).toBeNull();
    expect(finishNight(c, night({ exitX: 1010 })).lesson).toBe("first");
    expect(sail(c, "crude").rennX).toBe(1010);
    expect(finishNight(c, night({ ghostsUsed: 2, cloudsUsed: 3 })).lesson).toBe("ghost");
    expect(c.learned).toMatchObject({ ghost: true, cloud: false });
    expect(finishNight(c, night()).lesson).toBe("cloud");
    expect(finishNight(c, night()).lesson).toBe("again");
  });

  it("forgets everything when the ship gets a new name", () => {
    const c = newCampaign();
    c.money = 50_000;
    c.night = 3;
    c.learned = { ghost: true, cloud: true, exitX: 900 };
    c.heard.radio = true;
    expect(buy(c, "name")).toBe(true);
    expect(c.learned).toEqual({ ghost: false, cloud: false, exitX: null });
    expect(c.heard.radio).toBe(false);
  });

  it("weapons bring extra patrols tonight and tomorrow; medicine brings fishing boats", () => {
    const c = newCampaign();
    const usual = sail(c, "crude").patrols.length;
    expect(sail(c, "crates").patrols.length).toBe(usual + 1);
    finishNight(c, night({ cargo: "medicine" }));
    expect(sail(c, "crude").fleets.length).toBe(1);
  });
});

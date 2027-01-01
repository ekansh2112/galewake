import { describe, expect, it } from "vitest";
import { CARGO, CREW, FILE, SLOTS, YARD, buy, changes, dueOf, finishNight, known, newCampaign, nextSea, offers, payFor, photoLimit, sail, seaDone, settle, sides, strikeLimit, strip, type Campaign, type CargoId, type Ending } from "../../src/running/core/campaign.ts";
import { dailyRun, endlessNext, endlessStart, shareText } from "../../src/running/core/modes.ts";
import { ORDER, SEAS } from "../../src/running/core/seas.ts";
import { seeded } from "../../src/running/core/sea.ts";
import { BROKER, ENDINGS, SCENES, endingsOpen, newsFor, rennLog, sceneFor } from "../../src/running/core/story.ts";

const night = (over: Partial<Ending> = {}): Ending => ({ cargo: "crude", seized: false, pay: 42_000, photos: 0, heat: 0, cloudsUsed: 0, ghostsUsed: 0, exitX: 950, ...over });
const rich = (over: Partial<Campaign> = {}): Campaign => ({ ...newCampaign(), money: 500_000, ...over });

describe("money", () => {
  it("pays a bonus for a clean night, takes a cut per photo, and nothing when seized", () => {
    expect(finishNight(newCampaign(), night()).paid).toBe(48_300);
    expect(finishNight(newCampaign(), night({ photos: 1 })).paid).toBe(21_000);
    expect(finishNight(newCampaign("calm"), night({ photos: 2 })).paid).toBe(14_000);
    expect(photoLimit(newCampaign())).toBe(2);
    expect(photoLimit(newCampaign("calm"))).toBe(3);
    expect(finishNight(newCampaign(), night({ seized: true })).paid).toBe(0);
    expect(finishNight(newCampaign(), night({ cargo: "empty", pay: 15_000, photos: 4 })).cut).toBe(0);
  });

  it("pays less for the same cargo twice, and for a smaller hold", () => {
    const c = newCampaign();
    finishNight(c, night());
    expect(payFor(c, "crude")).toBe(31_500);
    c.fittings = ["tank"];
    expect(payFor(c, "crates")).toBe(54_600);
  });

  it("offers three different jobs every night", () => {
    const c = newCampaign();
    const seen = new Set<CargoId>();
    for (const sea of ORDER) for (let n = 0; n < 8; n += 1) {
      const jobs = offers({ ...c, sea, night: n });
      expect(new Set(jobs).size).toBe(3);
      jobs.forEach((j) => seen.add(j));
    }
    expect(seen.size).toBe(Object.keys(CARGO).length);
  });

  it("the bank waits once, for a price, and never at the last sea", () => {
    const c = newCampaign();
    c.money = 130_000;
    expect(settle(c)).toMatchObject({ due: 230_000, paid: false, lost: false });
    expect(c.overdue).toBe(120_000);
    expect(c.money).toBe(0);
    nextSea(c);
    expect(dueOf(c)).toBe(350_000);
    expect(settle(c).lost).toBe(true);
    const paid = rich();
    expect(settle(paid)).toMatchObject({ paid: true });
    expect(paid.money).toBe(270_000);
    expect(settle({ ...newCampaign(), sea: "ring" }).lost).toBe(true);
  });
});

describe("being caught", () => {
  it("a seized night isn't done: it has to be sailed again, and the Navy counts", () => {
    const c = rich({ night: 3, tonight: { text: "", boats: 1 } });
    expect(finishNight(c, night({ seized: true, photos: 2 })).paid).toBe(0);
    expect([c.night, c.strikes, c.money]).toEqual([3, 1, 500_000]);
    expect(c.tonight).not.toBeNull();
    finishNight(c, night());
    expect([c.night, c.strikes]).toEqual([4, 1]);
    nextSea(c);
    expect(c.strikes).toBe(0);
    expect([strikeLimit(newCampaign("calm")), strikeLimit(newCampaign()), strikeLimit(newCampaign("hard"))]).toEqual([5, 3, 2]);
  });

  it("every photo stays in Renn's file, follows you to the next sea, and makes patrols see farther", () => {
    const c = rich({ night: 3 });
    const before = sail(c, "crude");
    finishNight(c, night({ photos: 1 }));
    finishNight(c, night({ photos: 1 }));
    expect(c.file).toBe(2);
    nextSea(c);
    expect(c.file).toBe(2);
    expect(known(c)).toBeCloseTo(0.12);
    expect(sail({ ...c, sea: "strait", night: 3, learned: rich().learned, log: [] }, "crude").fit.loud).toBeCloseTo(before.fit.loud * 1.12);
    const patrols = sail(rich({ night: 3 }), "crude").patrols.length;
    expect(sail(rich({ night: 3, file: FILE.patrol }), "crude").patrols.length).toBe(patrols + 1);
    expect(known(rich({ file: 50 }))).toBe(known(rich({ file: FILE.max })));
  });

  it("clean nights thin the file, a new name empties it, and a decoy run adds nothing", () => {
    const c = rich({ night: 2, file: 3 });
    finishNight(c, night());
    expect(c.file).toBe(2);
    finishNight(c, night({ cargo: "empty", photos: 4 }));
    expect(c.file).toBe(2);
    expect(buy(c, "name")).toBe(true);
    expect(c.file).toBe(0);
    finishNight(c, night());
    expect(c.file).toBe(0);
  });
});

describe("the shipyard", () => {
  it("sells each fitting once, when you can pay and there is room, and buys it back for half", () => {
    const c = newCampaign();
    expect(buy(c, "engine")).toBe(false);
    c.money = 200_000;
    expect(buy(c, "engine")).toBe(true);
    expect(buy(c, "engine")).toBe(false);
    for (const id of ["tank", "quiet", "radio"] as const) expect(buy(c, id)).toBe(true);
    expect(c.fittings.length).toBe(SLOTS);
    expect(buy(c, "paint")).toBe(false);
    const before = c.money;
    strip(c, "tank");
    expect(c.money).toBe(before + YARD.tank.cost / 2);
    expect(buy(c, "paint")).toBe(true);
  });

  it("fittings and crew change the ship", () => {
    const plain = sail(rich({ night: 4 }), "crude");
    expect(sail(rich({ fittings: ["engine"] }), "crude").speed).toBeGreaterThan(plain.speed);
    expect(sail(rich(), "grain").speed).toBeLessThan(plain.speed);
    const at = { sea: "shallows", night: 2 } as const;
    expect(sail(rich(at), "crude").patrols.some((p) => p.unknown)).toBe(true);
    expect(sail(rich({ ...at, crew: { tam: 0 } }), "crude").patrols.some((p) => p.unknown)).toBe(false);
    const windy = { sea: "shallows", night: 3 } as const;
    expect(sail(rich(windy), "crude").surprises.length).toBe(1);
    expect(sail(rich({ ...windy, fittings: ["radio"] }), "crude").surprises.length).toBe(0);
  });
});

describe("the crew", () => {
  it("remembers what you carry, and leaves over it", () => {
    const c = rich({ crew: { tam: 0, lune: 0 } });
    expect(finishNight(c, night({ cargo: "crates" })).gone).toEqual([]);
    expect(finishNight(c, night({ cargo: "crates" })).gone).toEqual(["tam"]);
    expect(c.crew).toEqual({ lune: 2 });
    expect(c.left).toEqual(["tam"]);
  });

  it("likes it when you stop for people", () => {
    const c = rich({ crew: { ines: 0 } });
    finishNight(c, night({ helped: true }));
    expect(c.crew.ines).toBe(1);
    finishNight(c, night({ passed: true }));
    expect(c.crew.ines).toBe(0);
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
    const c = rich({ learned: { ghost: true, cloud: true, exitX: 900 } });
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

describe("the whole story", () => {
  it("has words for every night, cargo and sea", () => {
    for (const sea of ORDER) {
      expect(BROKER[sea].length).toBe(8);
      for (const cargo of Object.keys(CARGO) as CargoId[]) for (let n = 0; n < 8; n += 1) expect(newsFor(rich(), sea, n, cargo), `${sea} ${n} ${cargo}`).toBeTruthy();
    }
  });

  it("runs 32 nights, with a log every morning once Renn arrives, and reaches the last choice", () => {
    const c = newCampaign();
    const logs: string[] = [];
    let nights = 0;
    for (;;) {
      while (!seaDone(c)) {
        const scene = sceneFor(c, nights + 1);
        if (scene) {
          scene.choices[0]!.does(c);
          c.scenes.push(scene.id);
        }
        const { sea, night: n } = c;
        const cargo = offers(c)[nights % 2]!;
        const m = finishNight(c, night({ cargo, pay: payFor(c, cargo), cloudsUsed: 1 }));
        logs.push(rennLog(c, sea, n, m, false));
        nights += 1;
      }
      const s = settle(c);
      expect(s.lost).toBe(false);
      if (!nextSea(c)) break;
    }
    expect(nights).toBe(32);
    // Silent before she arrives, and on the last morning of each sea, when the bank does the talking.
    expect(logs.filter(Boolean).length).toBeGreaterThanOrEqual(25);
    expect(new Set(logs.filter(Boolean).map((l) => l.split(" The ship left")[0])).size).toBeGreaterThanOrEqual(24);
    expect(c.scenes.length).toBeGreaterThanOrEqual(15);
    expect(endingsOpen(c)).toContain("proof");
    expect(endingsOpen(c)).toContain("convoy");
  });

  it("every port scene can be reached and every ending has a way in", () => {
    for (const s of SCENES) expect(s.choices.length, s.id).toBeGreaterThan(0);
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
    expect(endingsOpen(newCampaign())).toEqual(["home"]);
    expect(endingsOpen(rich({ broker: 4, navy: 4, sel: 9 })).length).toBe(Object.keys(ENDINGS).length - 2);
    expect(Object.keys(CREW).every((id) => SCENES.some((s) => s.id === id))).toBe(true);
  });
});

describe("port scenes matter", () => {
  const before = (): Campaign => rich({ money: 50_000, crew: { ines: 0, bako: 0, lune: 0, tam: 0 }, learned: { ghost: false, cloud: false, exitX: 900 }, heard: { radio: true, weather: false } });

  for (const s of SCENES) for (const choice of s.choices) {
    it(`${s.id}: ${choice.say} changes something, and says what`, () => {
      const c = before();
      if (s.id in CREW) delete c.crew[s.id as keyof typeof CREW];
      const was = structuredClone(c);
      choice.does(c);
      const told = changes(was, c);
      expect(told.length).toBeGreaterThan(0);
      expect(told.join(" ")).not.toMatch(/undefined|NaN/);
    });
  }

  it("help for tonight reaches the chart, and is gone tomorrow", () => {
    const at = { sea: "shallows", night: 2 } as const;
    const plain = sail(rich(at), "crude");
    const c = rich({ ...at, tonight: { text: "", boats: 1, lookout: true, loud: 0.5, calm: true, pay: 1.1 } });
    const helped = sail(c, "crude");
    expect(helped.fleets.length).toBe(plain.fleets.length + 1);
    expect(helped.patrols.some((p) => p.unknown)).toBe(false);
    expect(helped.fit.loud).toBe(plain.fit.loud / 2);
    expect(helped.surprises).toEqual([]);
    expect(payFor(c, "crude")).toBeGreaterThan(payFor(rich(at), "crude"));
    finishNight(c, night());
    expect(c.tonight).toBeNull();
  });

  it("each side that trusts you helps every night", () => {
    const at = { sea: "shallows", night: 2 } as const;
    const plain = rich(at);
    expect(sail(rich({ ...at, sel: 4 }), "crude").fleets.length).toBe(sail(plain, "crude").fleets.length + 1);
    expect(payFor(rich({ ...at, broker: 4 }), "crude")).toBeGreaterThan(payFor(plain, "crude"));
    expect(payFor(rich({ ...at, broker: -2 }), "crude")).toBeLessThan(payFor(plain, "crude"));
    expect(sail(rich({ ...at, navy: 3 }), "crude").patrols.some((p) => p.unknown)).toBe(false);
    expect(sides(rich({ sel: 4, broker: 4, navy: 3 })).every((x) => /every|10%/i.test(x.text))).toBe(true);
  });

  it("a kinder bank bill still counts as paid late only when it was", () => {
    const c = rich({ money: 0, overdue: 2_000 });
    expect(settle(c).lost).toBe(false);
    expect(settle(c).lost).toBe(true);
  });
});

describe("the other modes", () => {
  it("gives everyone the same daily run, and different ones on different days", () => {
    const a = dailyRun(new Date("2027-01-02T03:00:00Z"));
    expect(dailyRun(new Date("2027-01-02T22:00:00Z"))).toEqual(a);
    const month = Array.from({ length: 30 }, (_, i) => dailyRun(new Date(Date.UTC(2027, 0, i + 1))));
    expect(new Set(month.map((d) => d.c.sea)).size).toBe(4);
    expect(new Set(month.map((d) => `${d.c.sea}${d.c.night}${d.cargo}`)).size).toBeGreaterThan(15);
    expect(shareText("2027-01-02", "The Ice", { seized: false, photos: 0, heat: 10, seconds: 60, paid: 1 })).toEqual({ score: 97, text: "Running Dark, 2027-01-02\nThe Ice: 97 out of 100, nobody saw me" });
    expect(shareText("2027-01-02", "The Ice", { seized: true, photos: 3, heat: 10, seconds: 60, paid: 1 }).score).toBe(0);
  });

  it("endless nights change sea every night and get harder", () => {
    const random = seeded(3);
    const c = endlessStart(random);
    for (let n = 1; n < 20; n += 1) {
      const was = c.sea;
      endlessNext(c, n, random);
      expect(c.sea).not.toBe(was);
      expect(SEAS[c.sea]).toBeDefined();
      if (n >= 8) expect(c.night).toBeGreaterThanOrEqual(4);
    }
  });
});

import { describe, expect, it } from "vitest";
import { hint, marksFromHere, ordersFor } from "../../src/running/core/orders.ts";
import { TICK, dist, inLane, seeded } from "../../src/running/core/sea.ts";
import { firstLine, carefulSignal, castGhost, laneLine, forecast, risk, routeOf, setRoute, shipAt, tick, type Voyage, type Mark } from "../../src/running/core/voyage.ts";
import { ALL, begin, live } from "./nights.ts";

describe("the chart keeps its promises", () => {
  it("forecasting changes nothing in the real night", () => {
    const v = begin(4);
    setRoute(v, routeOf(v, laneLine(v)));
    live(v, 60);
    const before = JSON.stringify({ ...v, route: 0 });
    forecast(v, v.route.slice(v.leg), true);
    ordersFor(v);
    hint(v, marksFromHere(v), seeded(1));
    expect(JSON.stringify({ ...v, route: 0 })).toBe(before);
  });

  it("every order ends the way it says", () => {
    let checked = 0;
    for (let n = 0; n < ALL.length; n += 1) {
      const make = (): Voyage => {
        const v = begin(n);
        v.patrols = v.patrols.filter((p) => !p.unknown);
        setRoute(v, routeOf(v, laneLine(v)));
        for (let i = 0; i < 700; i += 1) {
          v.signal = carefulSignal(v);
          if (tick(v).some((e) => e.kind === "seen")) break;
        }
        return v;
      };
      for (const order of ordersFor(make())) {
        const v = make();
        setRoute(v, order.route);
        if (order.id === "ghost") castGhost(v);
        const log = live(v);
        expect(log.some((e) => e.endsWith("board"))).toBe(order.forecast.boarded !== null);
        expect(log.filter((e) => e.endsWith("open")).length).toBe(order.forecast.open);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(25);
  });
});

describe("routes", () => {
  it("meet every buyer, moving ones included, and end at Belmar", () => {
    ALL.forEach((night, n) => {
      const v = begin(n);
      const route = routeOf(v, laneLine(v));
      night.stops.forEach((s, i) => {
        const at = route.findIndex((q) => q.stop === i);
        expect(at).toBeGreaterThan(0);
        expect(dist(route[at]!, { x: s.x + (s.vx ?? 0) * at * TICK, y: s.y + (s.vy ?? 0) * at * TICK })).toBeLessThan(6);
      });
      expect(dist(route[route.length - 1]!, v.sea.to)).toBeLessThan(10);
    });
  });

  it("redrawing at sea starts where the ship is and keeps the buyers still to come", () => {
    const v = begin(3);
    setRoute(v, routeOf(v, laneLine(v)));
    live(v, 120);
    const marks = marksFromHere(v);
    expect(dist(marks[0]!, shipAt(v))).toBeLessThan(1);
    expect(marks.filter((m) => m.stop !== undefined).length).toBe(2 - v.stopsDone);
    const again = routeOf(v, marks);
    expect(dist(again[0]!, shipAt(v))).toBeLessThan(10);
  });

  it("a hint always lowers the risk", () => {
    const v = begin(1);
    const marks = laneLine(v);
    const better = hint(v, marks, seeded(3));
    expect(better).not.toBeNull();
    expect(risk(forecast(v, routeOf(v, better!)))).toBeLessThan(risk(forecast(v, routeOf(v, marks))));
  });
});

describe("a hopeless tangle", () => {
  it("on Calm, the mate always gets the line off the rocks", () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      const random = seeded(seed * 31);
      const v = begin(3);
      let marks: Mark[] = firstLine(v);
      while (marks.length < 16) {
        const i = 1 + Math.floor(random() * (marks.length - 1));
        const [a, b] = [marks[i - 1]!, marks[i]!];
        marks.splice(i, 0, { x: (a.x + b.x) / 2 + (random() - 0.5) * 400, y: (a.y + b.y) / 2 + (random() - 0.5) * 400 });
      }
      marks = hint(v, marks, random) ?? marks;
      expect(forecast(v, routeOf(v, marks)).rocks).toBe(false);
    }
  }, 30_000);
});

describe("rules at sea", () => {
  it("an order to go nowhere keeps the ship where it is", () => {
    const v = begin(0);
    setRoute(v, routeOf(v, laneLine(v)));
    live(v, 50);
    const me = shipAt(v);
    expect(forecast(v, []).ship.length).toBeGreaterThan(0);
    setRoute(v, []);
    live(v, 10);
    expect(shipAt(v)).toMatchObject({ x: me.x, y: me.y });
  });

  it("a broadcasting ship in the lane is left alone; a dark one gets caught by port radar", () => {
    const calm = begin(0);
    calm.patrols = [];
    setRoute(calm, routeOf(calm, laneLine(calm)));
    for (let i = 0; i < 40; i += 1) tick(calm);
    expect(calm.heat).toBe(0);
    expect(inLane(calm.sea, shipAt(calm))).toBe(true);
    const dark = begin(0);
    setRoute(dark, routeOf(dark, laneLine(dark)));
    dark.signal = false;
    const events = Array.from({ length: 40 }, () => tick(dark)).flat();
    expect(events.some((e) => e.kind === "radar")).toBe(true);
    expect(dark.heat).toBeGreaterThan(40);
  });

  it("a buyer won't load a ship that is broadcasting", () => {
    const v = begin(0);
    v.patrols = [];
    setRoute(v, routeOf(v, laneLine(v)));
    for (let i = 0; i < 900; i += 1) {
      v.signal = true;
      tick(v);
    }
    expect(v.stopsDone).toBe(0);
    v.signal = false;
    for (let i = 0; i < 60; i += 1) tick(v);
    expect(v.stopsDone).toBe(1);
  });

  it("once Renn has worked out ghosts, they fool the others but not her", () => {
    const v = begin(2, { ghost: true });
    setRoute(v, routeOf(v, laneLine(v)));
    live(v, 110);
    const renn = v.patrols.find((p) => p.renn)!;
    const other = v.patrols.find((p) => !p.renn)!;
    renn.mode = other.mode = "chase";
    expect(castGhost(v)).toBe(true);
    expect(renn.mode).toBe("chase");
    expect(other.mode).toBe("ghost");
    expect(castGhost(v)).toBe(false);
  });
});

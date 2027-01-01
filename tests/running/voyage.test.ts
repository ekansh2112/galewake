import { describe, expect, it } from "vitest";
import { STRAIT } from "../../src/running/core/nights.ts";
import { hint, marksFromHere, nudge, ordersFor, redrawn, solve } from "../../src/running/core/orders.ts";
import { PORT_B, TICK, dist, inLane, seeded } from "../../src/running/core/sea.ts";
import { carefulSignal, castGhost, firstLine, forecast, isClean, now, risk, routeOf, setRoute, shipAt, startVoyage, tick, type Learned, type Voyage } from "../../src/running/core/voyage.ts";

const begin = (night: number, learned: Partial<Learned> = {}): Voyage =>
  startVoyage({ night: STRAIT[night]!, learned: { ghost: false, cloud: false, exitX: null, ...learned }, fit: { speed: 1, loud: 1 }, extraPatrols: 0, fleets: 0 });

/** Sails for real with a careful crew until it ends, listing what happened. */
function live(v: Voyage, stopAt = Infinity): string[] {
  const log: string[] = [];
  for (let i = 0; i < 2000 && i < stopAt; i += 1) {
    v.signal = carefulSignal(v);
    for (const e of tick(v)) {
      if (e.kind === "satellite") log.push(`${now(v).toFixed(1)} satellite ${e.how}`);
      else if (e.kind === "seen" || e.kind === "board" || e.kind === "arrived") log.push(`${now(v).toFixed(1)} ${e.kind}`);
      if (e.kind === "board" || e.kind === "arrived") return log;
    }
  }
  return log;
}
const promised = (f: ReturnType<typeof forecast>): string[] =>
  [...f.satellites.map((s) => [s.t, `satellite ${s.how}`] as const), ...f.seen.map((s) => [s.t, "seen"] as const), ...(f.boarded ? [[f.boarded.t, "board"] as const] : [])].sort((a, b) => a[0] - b[0]).map(([t, what]) => `${t.toFixed(1)} ${what}`);

describe("the eight nights of the Strait", () => {
  STRAIT.forEach((night, n) => {
    const exits = night.renn ? [null, 880, 960, 1060, 1200] : [null];
    for (const exitX of exits) {
      it(`night ${n + 1}, Renn at ${exitX ?? "her usual place"}: the first line is risky and a clean one exists`, () => {
        const v = begin(n, { exitX });
        const marks = firstLine(v);
        expect(isClean(forecast(v, routeOf(v, marks)))).toBe(false);
        let found = null;
        for (let seed = 1; seed <= 4 && !found; seed += 1) found = solve(v, marks, seeded(seed), 1500);
        expect(found).not.toBeNull();
      });
    }
  });
});

describe("the chart keeps its promises", () => {
  STRAIT.forEach((_, n) => {
    it(`night ${n + 1}: sailing a line does exactly what the forecast said`, () => {
      const random = seeded(40 + n);
      for (let k = 0; k < 12; k += 1) {
        const v = begin(n);
        // The forecast only covers patrols you know about.
        v.patrols = v.patrols.filter((p) => !p.unknown);
        let marks = firstLine(v);
        for (let i = 0; i < k; i += 1) marks = nudge(marks, random, 400);
        const route = routeOf(v, marks);
        const f = forecast(v, route);
        setRoute(v, route);
        expect(live(v).filter((e) => !e.includes("arrived")).sort()).toEqual(promised(f).sort());
      }
    });
  });

  it("forecasting changes nothing in the real night", () => {
    const v = begin(4);
    setRoute(v, routeOf(v, firstLine(v)));
    live(v, 60);
    const before = JSON.stringify({ ...v, route: 0 });
    forecast(v, v.route.slice(v.leg), true);
    ordersFor(v);
    hint(v, marksFromHere(v), seeded(1));
    expect(JSON.stringify({ ...v, route: 0 })).toBe(before);
  });

  it("every order ends the way it says", () => {
    let checked = 0;
    for (let n = 0; n < STRAIT.length; n += 1) {
      const make = (): Voyage => {
        const v = begin(n);
        v.patrols = v.patrols.filter((p) => !p.unknown);
        setRoute(v, routeOf(v, firstLine(v)));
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
    STRAIT.forEach((night, n) => {
      const v = begin(n);
      const route = routeOf(v, firstLine(v));
      night.stops.forEach((s, i) => {
        const at = route.findIndex((q) => q.stop === i);
        expect(at).toBeGreaterThan(0);
        expect(dist(route[at]!, { x: s.x + (s.vx ?? 0) * at * TICK, y: s.y + (s.vy ?? 0) * at * TICK })).toBeLessThan(6);
      });
      expect(dist(route[route.length - 1]!, PORT_B)).toBeLessThan(10);
    });
  });

  it("redrawing at sea starts where the ship is and keeps the buyers still to come", () => {
    const v = begin(3);
    setRoute(v, routeOf(v, firstLine(v)));
    live(v, 120);
    const marks = marksFromHere(v);
    expect(dist(marks[0]!, shipAt(v))).toBeLessThan(1);
    expect(marks.filter((m) => m.stop !== undefined).length).toBe(2 - v.stopsDone);
    const again = routeOf(v, marks);
    expect(dist(again[0]!, shipAt(v))).toBeLessThan(10);
  });

  it("a hint always lowers the risk", () => {
    const v = begin(1);
    const marks = firstLine(v);
    const better = hint(v, marks, seeded(3));
    expect(better).not.toBeNull();
    expect(risk(forecast(v, routeOf(v, better!)))).toBeLessThan(risk(forecast(v, routeOf(v, marks))));
  });
});

describe("the first mate", () => {
  STRAIT.forEach((_, n) => {
    it(`night ${n + 1}: pressing Hint leads to a clean line`, () => {
      const random = seeded(9 + n);
      const v = begin(n);
      let marks = firstLine(v);
      for (let i = 0; i < 12 && !isClean(forecast(v, routeOf(v, marks))); i += 1) marks = hint(v, marks, random) ?? marks;
      expect(isClean(forecast(v, routeOf(v, marks)))).toBe(true);
    });

    it(`night ${n + 1}: redrawing at sea never starts on the rocks`, () => {
      const v = begin(n);
      v.patrols = [];
      setRoute(v, solve(v, firstLine(v), seeded(2), 1500) ? routeOf(v, solve(v, firstLine(v), seeded(2), 1500)!.marks) : routeOf(v, firstLine(v)));
      for (let k = 0; k < 8; k += 1) {
        live(v, 50);
        if (v.leg >= v.route.length - 30) break;
        expect(forecast(v, routeOf(v, redrawn(v, seeded(k)))).rocks).toBe(false);
      }
    });
  });
});

describe("rules at sea", () => {
  it("a broadcasting ship in the lane is left alone; a dark one gets caught by port radar", () => {
    const calm = begin(0);
    calm.patrols = [];
    setRoute(calm, routeOf(calm, firstLine(calm)));
    for (let i = 0; i < 40; i += 1) tick(calm);
    expect(calm.heat).toBe(0);
    expect(inLane(shipAt(calm))).toBe(true);
    const dark = begin(0);
    setRoute(dark, routeOf(dark, firstLine(dark)));
    dark.signal = false;
    const events = Array.from({ length: 40 }, () => tick(dark)).flat();
    expect(events.some((e) => e.kind === "radar")).toBe(true);
    expect(dark.heat).toBeGreaterThan(40);
  });

  it("a buyer won't load a ship that is broadcasting", () => {
    const v = begin(0);
    v.patrols = [];
    setRoute(v, routeOf(v, firstLine(v)));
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
    setRoute(v, routeOf(v, firstLine(v)));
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

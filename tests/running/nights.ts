// Shared by the tests of Running Dark: how to begin a night and sail it, and the checks every night must pass.
import { describe, expect, it } from "vitest";
import { NIGHTS } from "../../src/running/core/nights.ts";
import { ORDER } from "../../src/running/core/seas.ts";
import { hint, nudge, offRocks, redrawn, solve } from "../../src/running/core/orders.ts";
import type { SeaId } from "../../src/running/core/sea.ts";
import { seeded } from "../../src/running/core/sea.ts";
import { carefulSignal, firstLine, forecast, isClean, now, routeOf, setRoute, startVoyage, tick, type Learned, type Voyage } from "../../src/running/core/voyage.ts";

/** Every night in the game, in order. */
export const ALL = ORDER.flatMap((sea) => NIGHTS[sea]);
export const nameOf = (n: number): string => `${ORDER[n >> 3]} ${(n % 8) + 1}`;

export const begin = (night: number, learned: Partial<Learned> = {}): Voyage =>
  startVoyage({ night: ALL[night]!, learned: { ghost: false, cloud: false, exitX: null, ...learned }, fit: { speed: 1, loud: 1 }, extraPatrols: 0, fleets: 0 });

/** Sails for real with a careful crew until it ends, listing what happened. */
export function live(v: Voyage, stopAt = Infinity): string[] {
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
export const promised = (f: ReturnType<typeof forecast>): string[] =>
  [...f.satellites.map((s) => [s.t, `satellite ${s.how}`] as const), ...f.seen.map((s) => [s.t, "seen"] as const), ...(f.boarded ? [[f.boarded.t, "board"] as const] : [])].sort((a, b) => a[0] - b[0]).map(([t, what]) => `${t.toFixed(1)} ${what}`);

/** One file per sea calls this, so the seas are checked side by side. */
export function checkNights(sea: SeaId): void {
  const nights = Array.from({ length: 8 }, (_, i) => ORDER.indexOf(sea) * 8 + i);
  describe("every night", () => {
    nights.forEach((n) => {
      const night = ALL[n]!;
      const exits = night.renn ? [null, 900, 1100] : [null];
      for (const exitX of exits) {
        it(`${nameOf(n)}, Renn at ${exitX ?? "her usual place"}: the first line is risky and a clean one exists`, () => {
          const v = begin(n, { exitX });
          const marks = firstLine(v);
          expect(isClean(forecast(v, routeOf(v, marks)))).toBe(false);
          let found = null;
          for (let seed = 1; seed <= 4 && !found; seed += 1) found = solve(v, marks, seeded(seed), 1500);
          expect(found).not.toBeNull();
        }, 30_000);
      }
    });
  });

  describe("the chart keeps its promises", () => {
    nights.forEach((n) => {
      it(`${nameOf(n)}: sailing a line does exactly what the forecast said`, () => {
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
  });

  describe("the first mate", () => {
    nights.forEach((n) => {
      it(`${nameOf(n)}: pressing Hint leads to a clean line`, () => {
        const random = seeded(9 + n);
        const v = begin(n);
        let marks = firstLine(v);
        for (let i = 0; i < 12 && !isClean(forecast(v, routeOf(v, marks))); i += 1) marks = hint(v, marks, random) ?? marks;
        expect(isClean(forecast(v, routeOf(v, marks)))).toBe(true);
      }, 30_000);

      it(`${nameOf(n)}: the chart never opens on the rocks`, () => {
        const v = begin(n);
        expect(forecast(v, routeOf(v, offRocks(v, firstLine(v), seeded(7)))).rocks).toBe(false);
      });

      it(`${nameOf(n)}: redrawing at sea never starts on the rocks`, () => {
        const v = begin(n);
        v.patrols = [];
        setRoute(v, solve(v, firstLine(v), seeded(2), 1500) ? routeOf(v, solve(v, firstLine(v), seeded(2), 1500)!.marks) : routeOf(v, firstLine(v)));
        for (let k = 0; k < 8; k += 1) {
          live(v, 50);
          if (v.leg >= v.route.length - 30) break;
          expect(forecast(v, routeOf(v, redrawn(v, seeded(k)))).rocks).toBe(false);
        }
      }, 30_000);
    });
  });
}

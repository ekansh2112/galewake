// What the captain can order when the plan breaks, each with its outcome worked out in advance.
import { TICK, onRocks, clamp, dist, inLane, laneY, walk, type Pt, type Sample } from "./sea.ts";
import { cloudX, forecast, isClean, now, risk, routeOf, shipAt, type Forecast, type Mark, type Voyage } from "./voyage.ts";

export type OrderId = "cloud" | "ghost" | "lane" | "still" | "hold";
export interface Order { id: OrderId; route: readonly Sample[]; forecast: Forecast; late: number }

const wait = (at: Pt, seconds: number, like: Sample, quiet = false): Sample[] =>
  Array.from({ length: Math.round(seconds / TICK) }, () => ({ x: at.x, y: at.y, a: like.a, done: like.done, ...(quiet ? { quiet: true } : {}) }));

/** Ways to get back to the plan from a given point. */
function onward(v: Voyage, from: Pt, startTicks: number): Sample[][] {
  const rest = v.route.slice(v.leg);
  const done = v.stopsDone;
  const later = { ...v, ticks: v.ticks + startTicks };
  const marks: Mark[] = [{ ...from, fixed: true }];
  const ways: Sample[][] = [];
  if (done < v.night.stops.length) {
    // Straight to the next buyer, then the rest of the trip as it was drawn.
    const stop = v.night.stops[done]!;
    marks.push({ x: stop.x, y: stop.y, stop: done, fixed: true });
    const after = rest.findIndex((s) => s.done > done);
    const there = routeOf(later, marks);
    if (after >= 0) {
      const end = there[there.length - 1]!;
      const tail = rest.slice(after);
      const moving = v.night.stops.some((s) => s.vx || s.vy);
      if (!moving) ways.push([...there, ...tail]);
      else {
        // Buyers on the move: draw the rest again from wherever the ship ends up.
        const next: Mark[] = [{ x: end.x, y: end.y, fixed: true }];
        for (let i = done + 1; i < v.night.stops.length; i += 1) next.push({ x: v.night.stops[i]!.x, y: v.night.stops[i]!.y, stop: i, fixed: true });
        const last = tail[tail.length - 1]!;
        next.push({ x: clamp(end.x + 320, 600, 2000), y: laneY(clamp(end.x + 320, 600, 2000)) }, { x: last.x, y: last.y, fixed: true });
        ways.push([...there, ...routeOf({ ...later, ticks: later.ticks + there.length, stopsDone: done + 1, loaded: 0 }, next)]);
      }
    }
    return ways;
  }
  let join = rest.findIndex((s) => s.x > from.x + 150);
  if (join < 0) join = rest.length - 1;
  const meet = rest[join]!;
  return [[...walk([from, meet], v.speed).map((s) => ({ ...s, done })), ...rest.slice(join + 1)]];
}

function best(v: Voyage, routes: readonly Sample[][]): { route: Sample[]; forecast: Forecast } | null {
  let top: { route: Sample[]; forecast: Forecast; score: number } | null = null;
  for (const route of routes) {
    const f = forecast(v, route);
    if (f.rocks) continue;
    const score = risk(f);
    if (!top || score < top.score) top = { route, forecast: f, score };
  }
  return top;
}

export function ordersFor(v: Voyage): Order[] {
  const rest = v.route.slice(v.leg);
  const me = shipAt(v);
  const t = now(v);
  const done = v.stopsDone;
  const out: Order[] = [];
  const add = (id: OrderId, found: { route: readonly Sample[]; forecast: Forecast } | null): void => {
    if (found) out.push({ id, ...found, late: (found.route.length - rest.length) * TICK });
  };
  const via = (to: Pt, seconds: number): Sample[][] => {
    const go: Sample[] = walk([me, to], v.speed).map((s) => ({ ...s, done }));
    const stay = wait(to, seconds, go[go.length - 1] ?? me);
    return onward(v, to, go.length + stay.length).map((rest2) => [...go, ...stay, ...rest2]);
  };
  const clouds = v.clouds
    .map((c) => {
      const eta = dist({ x: cloudX(c, t), y: c.y }, me) / v.speed;
      return { eta, to: { x: cloudX(c, t + eta), y: c.y } };
    })
    .filter((c) => c.eta < 8 && c.to.x > 250 && c.to.x < 2350)
    .sort((a, b) => a.eta - b.eta)
    .slice(0, 5);
  add("cloud", best(v, clouds.flatMap((c) => [1, 5, 9].flatMap((s) => via(c.to, s)))));
  if (v.night.ghost && !v.ghost && v.ghostWait <= 0) add("ghost", { route: rest, forecast: forecast(v, rest, true) });
  if (!inLane(me)) {
    add("lane", best(v, [30, 150, 290].flatMap((dx) => {
      const x = clamp(me.x + dx, 860, 2200);
      return [0, 4].flatMap((s) => via({ x, y: laneY(x) + Math.sign(me.y - laneY(x)) * 50 }, s));
    })));
  }
  add("still", best(v, [4, 8].map((s) => [...wait(me, s, me, true), ...rest])));
  add("hold", { route: rest, forecast: forecast(v, rest) });
  return out;
}

/** The line to start from when it's redrawn at sea, kept off the rocks. */
export function redrawn(v: Voyage, random: () => number): Mark[] {
  const marks = marksFromHere(v);
  return onRock(v, marks) ? (oneChange(v, marks, random, 400) ?? marks) : marks;
}
const onRock = (v: Voyage, marks: readonly Mark[]): boolean => routeOf(v, marks).some(onRocks);

/** The marks to drag when the line is redrawn at sea. */
export function marksFromHere(v: Voyage): Mark[] {
  const rest = v.route.slice(v.leg);
  const me = shipAt(v);
  const marks: Mark[] = [{ x: me.x, y: me.y, fixed: true }];
  const point = (i: number): Mark => {
    const s = rest[clamp(Math.round(i), 0, rest.length - 1)]!;
    return { x: s.x, y: s.y };
  };
  let from = 0;
  for (let stop = v.stopsDone; stop < v.night.stops.length; stop += 1) {
    const at = rest.findIndex((s) => s.stop === stop);
    if (at < 0) break;
    const steps = stop === v.stopsDone ? [0.35, 0.7] : [0.5];
    marks.push(...steps.map((k) => point(from + (at - from) * k)), { x: v.night.stops[stop]!.x, y: v.night.stops[stop]!.y, stop, fixed: true });
    from = rest.findIndex((s) => s.done > stop);
  }
  const last = rest.length - 1;
  marks.push(...[0.25, 0.5, 0.77].map((k) => point(from + (last - from) * k)), { x: rest[last]!.x, y: rest[last]!.y, fixed: true });
  return marks;
}

/**
 * What the first mate suggests: one helpful change, or, when no single change helps, a whole
 * new line with no known risk. Null when even that can't be found quickly.
 */
export function hint(v: Voyage, marks: readonly Mark[], random: () => number): Mark[] | null {
  return oneChange(v, marks, random) ?? solve(v, marks, random, 700)?.marks ?? solve(v, marks, random, 700)?.marks ?? null;
}

function oneChange(v: Voyage, marks: readonly Mark[], random: () => number, tries = 260): Mark[] | null {
  let top = risk(forecast(v, routeOf(v, marks))) - 2;
  let found: Mark[] | null = null;
  for (let n = 0; n < tries; n += 1) {
    const next = nudge(marks, random, n % 2 ? 520 : 170);
    const score = risk(forecast(v, routeOf(v, next), false, false));
    if (score < top) {
      top = score;
      found = next;
    }
  }
  return found;
}

/** Moves one mark, or two neighbours together, by up to half of size. */
export function nudge(marks: readonly Mark[], random: () => number, size: number): Mark[] {
  const free = marks.flatMap((m, i) => (m.fixed ? [] : [i]));
  const i = free[Math.floor(random() * free.length)]!;
  const both = random() < 0.4;
  const dx = (random() - 0.5) * size;
  const dy = (random() - 0.5) * size;
  return marks.map((m, j) => ((j === i || (both && j === i + 1)) && !m.fixed ? { ...m, x: clamp(m.x + dx, 545, 2115), y: clamp(m.y + dy, 60, 1440) } : m));
}

/** Searches for a line with no known risk. For tests and tuning. */
export function solve(v: Voyage, marks: readonly Mark[], random: () => number, tries: number): { marks: Mark[]; steps: number } | null {
  let now2 = [...marks];
  let f = forecast(v, routeOf(v, now2));
  let score = risk(f);
  for (let n = 0; n < tries; n += 1) {
    if (isClean(f)) return { marks: now2, steps: n };
    const next = nudge(now2, random, random() < 0.6 ? 500 : 140);
    const g = forecast(v, routeOf(v, next), false, false);
    const s = risk(g);
    if (s <= score) {
      now2 = next;
      f = g;
      score = s;
    }
  }
  return isClean(f) ? { marks: now2, steps: tries } : null;
}


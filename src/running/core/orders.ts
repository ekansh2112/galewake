// What the captain can order when the plan breaks, each with its outcome worked out in advance.
import { TICK, seeded, clamp, dist, inLane, onRocks, walk, type Pt, type Sample } from "./sea.ts";
import { BERG_CORE, cloudX, firstLine, forecast, isClean, now, paceOf, risk, routeOf, shipAt, type Forecast, type Mark, type Voyage } from "./voyage.ts";

export type OrderId = "cloud" | "crowd" | "ghost" | "lane" | "still" | "hold";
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
        next.push({ x: clamp(end.x + 320, 600, 2000), y: v.sea.lane(clamp(end.x + 320, 600, 2000)) }, { x: last.x, y: last.y, fixed: true });
        ways.push([...there, ...routeOf({ ...later, ticks: later.ticks + there.length, stopsDone: done + 1, loaded: 0 }, next)]);
      }
    }
    return ways;
  }
  let join = rest.findIndex((s) => s.x > from.x + 150);
  if (join < 0) join = rest.length - 1;
  const meet = rest[join]!;
  return [[...walk([from, meet], v.speed, false, paceOf(v)).map((s) => ({ ...s, done })), ...rest.slice(join + 1)]];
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
    const go: Sample[] = walk([me, to], v.speed, false, paceOf(v)).map((s) => ({ ...s, done }));
    const stay = wait(to, seconds, go[go.length - 1] ?? me);
    return onward(v, to, go.length + stay.length).map((rest2) => [...go, ...stay, ...rest2]);
  };
  const clouds = v.clouds
    .map((c) => {
      const eta = dist({ x: cloudX(c, t), y: c.y }, me) / v.speed;
      // Beside an iceberg, not into it
      const side = v.sea.bergs ? 66 * c.size * Math.sqrt((BERG_CORE + 1) / 2) * (Math.sign(me.y - c.y) || 1) : 0;
      return { eta, to: { x: cloudX(c, t + eta), y: c.y + side } };
    })
    .filter((c) => c.eta < 8 && c.to.x > 250 && c.to.x < 2350)
    .sort((a, b) => a.eta - b.eta)
    .slice(0, 5);
  add("cloud", best(v, clouds.flatMap((c) => [1, 5, 9].flatMap((s) => via(c.to, s)))));
  if (v.night.ghost && !v.ghost && v.ghostWait <= 0) add("ghost", { route: rest, forecast: forecast(v, rest, true) });
  if (!inLane(v.sea, me)) {
    add("lane", best(v, [30, 150, 290].flatMap((dx) => {
      const x = clamp(me.x + dx, 860, 2200);
      return [0, 4].flatMap((s) => via({ x, y: v.sea.lane(x) + Math.sign(me.y - v.sea.lane(x)) * 50 }, s));
    })));
  }
  const crowds = v.fleets.map((f) => ({ eta: dist(f, me) / v.speed, to: f })).filter((f) => f.eta < 8).sort((a, b) => a.eta - b.eta).slice(0, 2);
  if (crowds.length) add("crowd", best(v, crowds.flatMap((c) => [1, 5, 9].flatMap((s) => via(c.to, s)))));
  add("still", best(v, [4, 8].map((s) => [...wait(me, s, me, true), ...rest])));
  add("hold", { route: rest, forecast: forecast(v, rest) });
  return out;
}

/** Nudges a line off the rocks, so nobody starts from one that can't be sailed. */
export function offRocks(v: Voyage, marks: Mark[], random: () => number): Mark[] {
  return onRock(v, marks) ? (finish(oneChange(v, marks, random, 400)) ?? marks) : marks;
}
/** The line to start from when it's redrawn at sea. */
export const redrawn = (v: Voyage, random: () => number): Mark[] => offRocks(v, marksFromHere(v), random);
const onRock = (v: Voyage, marks: readonly Mark[]): boolean => routeOf(v, marks).some((s) => onRocks(v.sea, s));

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
export const hint = (v: Voyage, marks: readonly Mark[], random: () => number, whole = true): Mark[] | null => finish(hinting(v, marks, random, whole));

/** The same, a few forecasts at a time, so a slow phone keeps drawing while the mate thinks. */
export type Thinking = Generator<undefined, Mark[] | null, undefined>;
export function* hinting(v: Voyage, marks: readonly Mark[], random: () => number, whole = true): Thinking {
  let start = withBends(v, marks);
  if (start.length > marks.length && onRock(v, start)) start = (yield* oneChange(v, start, random, 400)) ?? start;
  // The first idea on a bare line: use the lane. It isn't an answer yet, but it's where one starts.
  if (start.length > marks.length && risk(forecast(v, routeOf(v, start), false, false)) < risk(forecast(v, routeOf(v, marks), false, false))) return start;
  const change = yield* oneChange(v, start, random, whole ? 260 : 50);
  if (!whole || (change && !onRock(v, change))) return change;
  const line = onRock(v, start) ? null : yield* newLine(v, start, random, 700);
  if (line) return line;
  // A hopeless tangle: forget the bends and start again along the lane
  const fresh = withBends(v, marks.filter((m) => m.fixed));
  return (yield* newLine(v, fresh, random, 700)) ?? (yield* newLine(v, fresh, random, 700)) ?? (onRock(v, marks) ? yield* oneChange(v, fresh, random, 400) : null);
}
/** A whole clean line along the lane, for the practice night. */
export function* finishing(v: Voyage): Thinking {
  const bare = firstLine(v);
  for (let seed = 1; seed < 9; seed += 1) {
    const line = yield* newLine(v, withBends(v, bare), seeded(seed), 900);
    if (line) return line;
  }
  return null;
}
/** Gives every bare stretch dots to bend it by: along the lane near a port, in the middle elsewhere. */
export function withBends(v: Voyage, marks: readonly Mark[]): Mark[] {
  const lane = (x: number): Mark => ({ x, y: v.sea.lane(x) });
  const mid = (a: Pt, b: Pt): Mark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return marks.flatMap((m, i) => {
    const next = marks[i + 1];
    if (!next || !m.fixed || !next.fixed) return [m];
    if (i === 0 && m.x < 400) return [m, lane(600), lane(900), mid(lane(900), next)];
    if (i === marks.length - 2 && m.x < 1750) return [m, mid(m, lane(1750)), lane(1750), lane(2060)];
    return [m, mid(m, next)];
  });
}
function finish(work: Thinking): Mark[] | null {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
const PAUSE = 4;

function* oneChange(v: Voyage, marks: readonly Mark[], random: () => number, tries = 260): Thinking {
  let top = risk(forecast(v, routeOf(v, marks))) - 2;
  let found: Mark[] | null = null;
  for (let n = 0; n < tries; n += 1) {
    if (n % PAUSE === 0) yield;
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

/** Searches for a line with no known risk. */
function* newLine(v: Voyage, marks: readonly Mark[], random: () => number, tries: number, count?: { steps: number }): Thinking {
  let line = [...marks];
  let f = forecast(v, routeOf(v, line));
  let score = risk(f);
  for (let n = 0; n < tries && !isClean(f); n += 1) {
    if (n % PAUSE === 0) yield;
    if (count) count.steps = n + 1;
    const next = nudge(line, random, random() < 0.6 ? 500 : 140);
    const g = forecast(v, routeOf(v, next), false, false);
    const s = risk(g);
    if (s <= score) {
      line = next;
      f = g;
      score = s;
    }
  }
  return isClean(f) ? line : null;
}
/** The same search in one go, for tests and tuning. */
export function solve(v: Voyage, marks: readonly Mark[], random: () => number, tries: number): { marks: Mark[]; steps: number } | null {
  const count = { steps: 0 };
  const line = finish(newLine(v, marks, random, tries, count));
  return line && { marks: line, steps: count.steps };
}

/** A detour to a place and back to the plan, staying a while: for answering a distress call. */
export function detour(v: Voyage, to: Pt, seconds: number): Sample[] {
  const me = shipAt(v);
  const go: Sample[] = walk([me, to], v.speed, false, paceOf(v)).map((s) => ({ ...s, done: v.stopsDone }));
  const stay = wait(to, seconds, go[go.length - 1] ?? me);
  const on = onward(v, to, go.length + stay.length)[0]!;
  return [...go, ...stay, ...on];
}

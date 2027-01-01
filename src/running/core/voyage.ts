// One night at sea. tick() is the only thing that moves time, for the live game and for
// every forecast alike, so what the chart promises is what happens.
import type { Night } from "./nights.ts";
import {
  ISLES, PORT_A, PORT_B, TICK, WORLD, angleTo, clamp, dist, heading, inLane, inRadar, laneY, lerp, onRocks, turn, walk,
  type Pt, type Sample,
} from "./sea.ts";

export const SPEED = { ship: 64, patrol: 47, chase: 69 } as const;
export const SIGHT = { range: 205, angle: 0.5, close: 74, board: 56 } as const;
export const LOAD_SECONDS = 5;
const GHOST = { seconds: 13, wait: 24 } as const;
const BAND_SPEED = 760;
const BAND_START = -200;

export interface Cloud { x0: number; y: number; v: number; size: number; shape: number }
export interface Trader extends Pt { dir: 1 | -1; speed: number; name: string; told: boolean }
export interface Ghost extends Pt { a: number; dir: 1 | -1; left: number }
export type PatrolMode = "patrol" | "chase" | "look" | "ghost" | "return";
export interface Patrol extends Pt {
  a: number;
  mode: PatrolMode;
  beat: ReadonlyArray<Pt & { a: number }>;
  offset: number;
  target: Pt;
  rejoin: number;
  lost: number;
  wake: number;
  busy: number;
  duped: boolean;
  renn: boolean;
  /** Only "last seen" on the chart until you come near it. */
  unknown: boolean;
}
/** What Renn has worked out, and where she waits. */
export interface Learned { ghost: boolean; cloud: boolean; exitX: number | null }
export interface ShipFit { speed: number; loud: number }
export interface Setup { night: Night; learned: Learned; fit: ShipFit; extraPatrols: number; fleets: number }

export interface Voyage {
  readonly night: Night;
  readonly learned: Learned;
  readonly speed: number;
  readonly sight: number;
  readonly south: boolean;
  readonly clouds: readonly Cloud[];
  readonly fleets: readonly Pt[];
  readonly rennX: number | null;
  ticks: number;
  route: readonly Sample[];
  leg: number;
  stopsDone: number;
  loaded: number;
  signal: boolean;
  ghost: Ghost | null;
  ghostWait: number;
  heat: number;
  shield: number;
  photos: number;
  passes: number;
  passMet: boolean;
  radarPing: number;
  patrols: Patrol[];
  traders: Trader[];
  exitX: number | null;
}

export type Cover = "" | "cloud" | "fleet";
export type Meeting = "lane" | "cloud" | "fleet" | "ghost" | "open";
export type SeaEvent =
  | { kind: "satellite"; how: Meeting; at: Pt }
  | { kind: "seen" | "lost" | "board" | "found"; patrol: number; at: Pt }
  | { kind: "radar" | "reported"; at: Pt; by?: string }
  | { kind: "loaded"; stop: number; at: Pt }
  | { kind: "arrived"; at: Pt };

export const now = (v: Voyage): number => v.ticks * TICK;
export const shipAt = (v: Voyage): Sample => v.route[v.leg] ?? { ...PORT_A, a: Math.PI / 2, done: 0 };

// ---------- Setting up ----------
export function startVoyage(s: Setup): Voyage {
  const { night } = s;
  const south = night.stops[0]!.y > 800;
  const clouds = Array.from({ length: night.clouds }, (_, i): Cloud => ({
    x0: 430 + ((i * 433 + night.shift) % 1760),
    y: (south ? 900 : 70) + ((i * 271 + night.shift) % (south ? 520 : 600)),
    v: (2 + (i % 4)) * night.drift,
    shape: i % 3,
    size: 1 + (i % 3) * 0.18,
  }));
  const count = Math.min(5, night.patrols + night.unknown + s.extraPatrols);
  const patrols = Array.from({ length: count }, (_, i): Patrol => {
    const cx = lerp(900, 1900, count === 1 ? 0.45 : i / (count - 1));
    const cy = south ? 1090 : 480;
    const beat = [{ x: cx - 200, y: cy - 90 }, { x: cx + 200, y: cy - 130 }, { x: cx + 180, y: cy + 110 }, { x: cx - 180, y: cy + 120 }];
    return newPatrol(beat, i * 130 + night.beat, { unknown: i >= 1 && i <= night.unknown, renn: false });
  });
  let rennX: number | null = null;
  if (night.renn) {
    rennX = clamp(s.learned.exitX ?? 1000, 860, 1750);
    const y = south ? 965 : 585;
    const far = y + (south ? 80 : -80);
    patrols.push(newPatrol([{ x: rennX - 270, y }, { x: rennX - 250, y: far }, { x: rennX + 270, y: far }, { x: rennX + 270, y }], 0, { unknown: false, renn: true }));
  }
  const lanes: ReadonlyArray<readonly [number, 1 | -1, string]> = [[520, 1, "MV Alder"], [1000, -1, "Kestrel Bay"], [1500, 1, "Ostrava"], [2050, -1, "Lady Wren"]];
  return {
    night, learned: s.learned, south, clouds, rennX,
    speed: SPEED.ship * s.fit.speed,
    sight: SIGHT.range * night.moon * s.fit.loud,
    fleets: [1010, 1560, 1840].slice(0, s.fleets).map((x, i) => ({ x, y: (south ? [1010, 1180, 980] : [500, 330, 300])[i]! })),
    ticks: 0, route: [], leg: 0, stopsDone: 0, loaded: 0, signal: true, ghost: null, ghostWait: 0, heat: 0, shield: 0, photos: 0, passes: 0, passMet: true, radarPing: 0, exitX: null,
    patrols,
    traders: lanes.map(([x, dir, name]) => ({ x, y: laneY(x) + dir * 62, dir, name, speed: 34 + (x % 9), told: false })),
  };
}

function newPatrol(beat: readonly Pt[], offset: number, who: { unknown: boolean; renn: boolean }): Patrol {
  const loop = walk(beat, SPEED.patrol, true);
  const p: Patrol = { x: 0, y: 0, a: 0, mode: "patrol", beat: loop, offset, target: { x: 0, y: 0 }, rejoin: 0, lost: 0, wake: 0, busy: 0, duped: false, ...who };
  onBeat(p, 0);
  return p;
}

function onBeat(p: Patrol, ticks: number): void {
  const n = p.beat.length;
  const q = p.beat[(((ticks + p.offset) % n) + n) % n]!;
  p.x = q.x;
  p.y = q.y;
  p.a = q.a;
}

// ---------- What hides you ----------
export function cloudX(c: Cloud, t: number): number {
  const x = c.x0 + c.v * t;
  return x > 2400 ? x - 2200 : x;
}
/** margin below 1 asks for more cloud overhead than strictly needed. */
export function coverAt(v: Voyage, p: Pt, t: number, margin = 1): Cover {
  if (v.fleets.some((f) => dist(f, p) < 100)) return "fleet";
  return v.clouds.some((c) => ((p.x - cloudX(c, t)) / (118 * c.size)) ** 2 + ((p.y - c.y) / (66 * c.size)) ** 2 < margin) ? "cloud" : "";
}
/** Where the satellite's line is now, or null between passes. */
export function bandX(v: Voyage, t = now(v)): number | null {
  const pass = Math.floor(t / v.night.sat + 1e-9);
  if (pass < 1) return null;
  const x = BAND_START + BAND_SPEED * (t - pass * v.night.sat);
  return x > WORLD.w + 300 ? null : x;
}

// ---------- Routes ----------
/** A point of the drawn line. Stops and ends can't be dragged. */
export interface Mark extends Pt { stop?: number; fixed?: boolean }

export function firstLine(v: Voyage): Mark[] {
  const lane = (x: number): Mark => ({ x, y: laneY(x) });
  const mid = (a: Pt, b: Pt): Mark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const stops = v.night.stops.map((s, i): Mark => ({ x: s.x, y: s.y, stop: i, fixed: true }));
  const between = stops.slice(1).flatMap((s, i) => [mid(stops[i]!, s), s]);
  const out = lane(900);
  const home = lane(1750);
  return [{ x: 300, y: 790, fixed: true }, lane(600), out, mid(out, stops[0]!), stops[0]!, ...between, mid(stops[stops.length - 1]!, home), home, lane(2060), { ...PORT_B, fixed: true }];
}

/** Turns marks into a route from where the voyage is now. Moving buyers are met where they'll be. */
export function routeOf(v: Voyage, marks: readonly Mark[]): Sample[] {
  const out: Sample[] = [];
  let from = 0;
  let done = v.stopsDone;
  for (let i = 1; i < marks.length; i += 1) {
    const stop = marks[i]!.stop;
    if (stop === undefined && i < marks.length - 1) continue;
    const leg = marks.slice(from, i + 1).map((m): Pt => ({ x: m.x, y: m.y }));
    if (from > 0 && marks[from]!.stop !== undefined && out.length) leg[0] = { x: out[out.length - 1]!.x, y: out[out.length - 1]!.y };
    if (stop === undefined) {
      out.push(...walk(leg, v.speed).map((s) => ({ ...s, done })));
    } else {
      const s = v.night.stops[stop]!;
      const at = (ticks: number): Pt => stopAt(s, (v.ticks + ticks) * TICK);
      let path = walk(leg, v.speed);
      for (let tries = 0; tries < 6 && (s.vx || s.vy); tries += 1) {
        leg[leg.length - 1] = at(out.length + path.length);
        path = walk(leg, v.speed);
      }
      const arrive = out.length + path.length;
      out.push(...path.map((q) => ({ ...q, done })));
      const wait = Math.round((LOAD_SECONDS - (stop === v.stopsDone ? v.loaded : 0) + 0.6) / TICK);
      const face = s.vx || s.vy ? heading({ x: 0, y: 0 }, { x: s.vx ?? 0, y: s.vy ?? 0 }) : path[path.length - 1]?.a ?? 0;
      for (let n = 0; n < wait; n += 1) out.push({ ...at(arrive + n), a: face, stop, done });
      done += 1;
    }
    from = i;
  }
  return out;
}
export const stopAt = (s: { x: number; y: number; vx?: number; vy?: number }, t: number): Pt => ({ x: s.x + (s.vx ?? 0) * t, y: s.y + (s.vy ?? 0) * t });

export function setRoute(v: Voyage, route: readonly Sample[]): void {
  v.route = route;
  v.leg = 0;
}

// ---------- Patrols ----------
interface Quarry extends Pt { cover: Cover; legal: boolean; quiet: boolean; hunted: boolean; shielded: boolean; ghost: Ghost | null; ticks: number }

function goBack(p: Patrol): void {
  p.mode = "return";
  let near = Infinity;
  p.beat.forEach((q, i) => {
    const d = dist(q, p);
    if (d < near) { near = d; p.rejoin = i; }
  });
}

export function sightOf(v: Voyage, p: Patrol, cover: Cover, quiet = false): number {
  const hidden = cover === "fleet" ? 0.35 : cover === "cloud" ? (v.learned.cloud ? 0.9 : 0.45) : 1;
  return v.sight * (p.renn ? 1.1 : 1) * hidden * (quiet ? 0.5 : 1);
}

function movePatrol(v: Voyage, p: Patrol, q: Quarry): "seen" | "lost" | "board" | null {
  p.busy = Math.max(0, p.busy - TICK);
  const d = dist(p, q);
  const off = Math.abs(angleTo(p.a, heading(p, q)));
  const fooled = q.ghost !== null && d > 90 && !(p.renn && v.learned.ghost);
  const sees = !p.busy && !q.shielded && !q.legal && !fooled && ((d < sightOf(v, p, q.cover, q.quiet) && off < SIGHT.angle) || d < (q.quiet ? 48 : SIGHT.close));
  let event: "seen" | "lost" | null = null;
  if (sees) {
    if (p.mode !== "chase") {
      event = p.mode === "ghost" ? null : "seen";
      p.wake = 1.6;
      p.duped = false;
    }
    p.mode = "chase";
    p.lost = 0;
    p.target = { x: q.x, y: q.y };
  } else if (p.mode === "chase" && fooled) {
    p.mode = "ghost";
  } else if (p.mode === "chase") {
    p.lost += TICK;
    if (q.quiet && !p.duped) {
      // Engines off: they search beside you, on the side you weren't drifting to.
      p.duped = true;
      const side = Math.sin(p.a) * (q.y - p.y) + Math.cos(p.a) * (q.x - p.x) > 0 ? -1 : 1;
      p.target = { x: p.target.x + Math.cos(p.a) * side * 150, y: p.target.y + Math.sin(p.a) * side * 150 };
    }
    if (p.lost > 1.1 && !q.cover && !q.legal && !q.quiet) p.target = { x: lerp(p.target.x, q.x, TICK), y: lerp(p.target.y, q.y, TICK) };
    if (p.lost > 3 || q.legal) {
      goBack(p);
      event = "lost";
    }
  }
  if (q.hunted && !p.busy && !q.shielded && (p.mode === "patrol" || p.mode === "return")) {
    p.mode = "chase";
    p.lost = 0;
    p.target = { x: q.x, y: q.y };
  }
  if (p.mode === "ghost" && !q.ghost) goBack(p);
  if (p.mode === "patrol") {
    onBeat(p, q.ticks);
  } else {
    const goal = p.mode === "ghost" ? q.ghost! : p.mode === "return" ? p.beat[p.rejoin]! : p.target;
    const left = dist(p, goal);
    if (p.mode === "look" && left < 40) goBack(p);
    if (p.mode === "return" && left < 14) {
      p.offset = p.rejoin - q.ticks;
      p.mode = "patrol";
    }
    p.wake = Math.max(0, p.wake - TICK);
    const speed = p.busy ? 20 : p.wake ? 8 : p.mode === "chase" ? SPEED.chase * (p.renn ? 1.05 : 1) : p.mode === "return" ? SPEED.patrol * 1.15 : SPEED.chase * 0.9;
    p.a = turn(p.a, heading(p, goal), TICK * (p.mode === "chase" ? 1.5 : 1.8));
    const go = Math.min(speed * TICK, left);
    p.x += Math.sin(p.a) * go;
    p.y -= Math.cos(p.a) * go;
    for (const i of ISLES) {
      const k = dist(p, i);
      if (k < i.r + 30) {
        p.x = i.x + ((p.x - i.x) / k) * (i.r + 30);
        p.y = i.y + ((p.y - i.y) / k) * (i.r + 30);
      }
    }
  }
  return sees && d < SIGHT.board ? "board" : event;
}

/** They believed you: this patrol leaves, and nobody bothers you for a moment. */
export function letGo(v: Voyage, patrol: number): void {
  const p = v.patrols[patrol]!;
  p.busy = 12;
  goBack(p);
  v.shield = 7;
  v.heat = Math.max(0, v.heat - 35);
}

/** The nearest free patrol goes to look at a place. */
function sendPatrol(v: Voyage, at: Pt): void {
  const free = v.patrols.filter((p) => !p.busy && (p.mode === "patrol" || p.mode === "return"));
  const near = free.sort((a, b) => dist(a, at) - dist(b, at))[0];
  if (near) {
    near.mode = "look";
    near.target = { x: at.x, y: at.y };
  }
}

// ---------- Time ----------
export function newGhost(v: Voyage): Ghost {
  const me = shipAt(v);
  const next = v.night.stops[v.stopsDone];
  return { x: me.x, y: me.y, a: me.a, dir: next && next.x < me.x ? -1 : 1, left: v.learned.ghost ? GHOST.seconds / 2 : GHOST.seconds };
}
export function castGhost(v: Voyage): boolean {
  if (!v.night.ghost || v.ghost || v.ghostWait > 0) return false;
  v.ghost = newGhost(v);
  v.signal = false;
  for (const p of v.patrols) if ((p.mode === "chase" || p.mode === "look") && !(p.renn && v.learned.ghost)) p.mode = "ghost";
  return true;
}

/** Moves the night on by a tenth of a second and says what happened. */
export function tick(v: Voyage): SeaEvent[] {
  const events: SeaEvent[] = [];
  v.ticks += 1;
  const t = now(v);
  const at = v.route[v.leg]!;
  const ahead = v.route[v.leg + 1];
  const waiting = at.stop !== undefined && at.stop === v.stopsDone && ahead?.stop !== at.stop;
  if (ahead && !waiting) v.leg += 1;
  const me = v.route[v.leg]!;
  const loading = me.stop !== undefined && me.stop === v.stopsDone;
  const lane = inLane(me) && me.stop === undefined;
  const dark = !v.signal;
  v.shield = Math.max(0, v.shield - TICK);

  for (const s of v.traders) {
    s.x += s.speed * s.dir * TICK;
    if (s.x > 2280) s.x = 330;
    if (s.x < 320) s.x = 2270;
    s.y = laneY(s.x) + s.dir * 62;
    if (dark && !v.ghost && !s.told && dist(s, me) < 120) {
      s.told = true;
      v.heat = Math.min(100, v.heat + 18);
      events.push({ kind: "reported", at: me, by: s.name });
    }
  }
  if (dark && !lane && v.exitX === null) v.exitX = me.x;
  v.heat = clamp(v.heat + (v.signal ? (lane ? -4 : 11) : -0.8) * TICK, 0, 100);
  v.radarPing = Math.max(0, v.radarPing - TICK);
  if (dark && !v.ghost && inRadar(me)) {
    v.heat = Math.min(100, v.heat + 17 * TICK);
    if (v.radarPing <= 0) {
      v.radarPing = 3;
      sendPatrol(v, me);
      events.push({ kind: "radar", at: me });
    }
  }
  if (v.ghost) {
    const g = v.ghost;
    g.left -= TICK;
    g.a = turn(g.a, (g.dir * Math.PI) / 2 + clamp((laneY(g.x) - g.y) / 200, -0.9, 0.9) * g.dir, TICK);
    g.x += Math.sin(g.a) * SPEED.ship * TICK;
    g.y -= Math.cos(g.a) * SPEED.ship * TICK;
    if (g.left <= 0) {
      v.ghost = null;
      v.ghostWait = GHOST.wait;
    }
  } else v.ghostWait = Math.max(0, v.ghostWait - TICK);

  const cover = coverAt(v, me, t);
  const pass = Math.floor(t / v.night.sat + 1e-9);
  if (pass > v.passes) {
    v.passes = pass;
    v.passMet = false;
  }
  const band = bandX(v, t);
  if (!v.passMet && band !== null && band >= me.x - 65) {
    v.passMet = true;
    const how: Meeting = v.signal ? "lane" : v.ghost ? "ghost" : cover || "open";
    if (how === "open") {
      v.photos += 1;
      v.heat = Math.min(100, v.heat + 34);
      sendPatrol(v, me);
    }
    events.push({ kind: "satellite", how, at: me });
  }

  const quarry: Quarry = { x: me.x, y: me.y, cover, legal: v.signal && lane && v.heat < 100, quiet: me.quiet === true, hunted: v.heat >= 100, shielded: v.shield > 0, ghost: v.ghost, ticks: v.ticks };
  v.patrols.forEach((p, i) => {
    const what = movePatrol(v, p, quarry);
    if (what === "seen") v.heat = Math.min(100, v.heat + 10);
    if (what) events.push({ kind: what, patrol: i, at: me });
    if (p.unknown && dist(p, me) < 430) {
      p.unknown = false;
      events.push({ kind: "found", patrol: i, at: me });
    }
  });

  if (loading && dark) {
    v.loaded += TICK;
    if (v.loaded >= LOAD_SECONDS) {
      events.push({ kind: "loaded", stop: v.stopsDone, at: me });
      v.stopsDone += 1;
      v.loaded = 0;
    }
  }
  if (v.stopsDone === v.night.stops.length && v.leg === v.route.length - 1 && v.signal) events.push({ kind: "arrived", at: me });
  return events;
}

/** The signal a careful crew would show: on in the lane, off everywhere else. */
export const carefulSignal = (v: Voyage): boolean => {
  const next = v.route[Math.min(v.leg + 1, v.route.length - 1)];
  return next !== undefined && inLane(next) && next.stop === undefined && !v.ghost;
};

// ---------- Forecasts ----------
export interface Forecast {
  satellites: Array<{ t: number; at: Pt; how: Meeting }>;
  seen: Array<{ t: number; at: Pt; renn: boolean }>;
  boarded: { t: number; at: Pt } | null;
  radar: boolean;
  rocks: boolean;
  /** Satellites that catch you in the open. */
  open: number;
  /** Still being chased when the forecast ends. */
  chased: boolean;
  seconds: number;
  /** Positions of the patrols you know about, tick by tick: x, y, heading, mode. */
  trace: Array<Array<readonly [number, number, number, PatrolMode]>>;
}

/** Sails a copy of the night along a route, against every patrol you know about. */
export function forecast(v: Voyage, route: readonly Sample[], withGhost = false, keepTrace = true): Forecast {
  const copy: Voyage = { ...v, route, leg: 0, ghost: v.ghost && { ...v.ghost }, patrols: v.patrols.filter((p) => !p.unknown).map((p) => ({ ...p })), traders: v.traders.map((s) => ({ ...s })) };
  if (withGhost) castGhost(copy);
  const f: Forecast = { satellites: [], seen: [], boarded: null, radar: false, rocks: route.some(onRocks), open: 0, chased: false, seconds: route.length * TICK, trace: [] };
  for (let i = 0; i < route.length + 20; i += 1) {
    copy.signal = carefulSignal(copy);
    if (keepTrace) f.trace.push(copy.patrols.map((p) => [p.x, p.y, p.a, p.mode] as const));
    for (const e of tick(copy)) {
      const t = now(copy);
      const at = { x: e.at.x, y: e.at.y };
      if (e.kind === "satellite") {
        f.satellites.push({ t, at, how: e.how });
        if (e.how === "open") f.open += 1;
      } else if (e.kind === "seen") f.seen.push({ t, at, renn: copy.patrols[e.patrol]!.renn });
      else if (e.kind === "radar") f.radar = true;
      else if (e.kind === "board") {
        f.boarded = { t, at };
        return f;
      } else if (e.kind === "arrived") return f;
    }
  }
  f.chased = copy.patrols.some((p) => p.mode === "chase");
  return f;
}

/** Lower is better. Used to rank orders and for the first mate's hints. */
export const risk = (f: Forecast): number =>
  (f.boarded ? 130 - Math.min(60, f.boarded.t) : 0) + (f.chased ? 12 : 0) + f.open * 18 + f.seen.length * 14 + (f.radar ? 25 : 0) + (f.rocks ? 1000 : 0) + f.seconds * 0.3;
export const isClean = (f: Forecast): boolean => !f.boarded && !f.open && !f.seen.length && !f.radar && !f.rocks;

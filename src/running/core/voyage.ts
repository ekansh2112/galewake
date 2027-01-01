// One night at sea. tick() is the only thing that moves time, for the live game and for
// every forecast alike, so what the chart promises is what happens.
import type { Night } from "./nights.ts";
import { TICK, WORLD, aground, angleTo, clamp, dist, heading, inIce, inLane, inRadar, lerp, onRocks, turn, walk, type Pt, type Sample, type Sea } from "./sea.ts";
import { SEAS } from "./seas.ts";

export const SPEED = { ship: 64, patrol: 47, chase: 69 } as const;
export const SIGHT = { range: 205, angle: 0.5, close: 74, board: 56 } as const;
export const LOAD_SECONDS = 5;
/** When the sky starts to pale, and when the night is over, in seconds. Most trips take about a minute. */
export const DAWN = { light: 150, over: 180 } as const;
/** Drones see all round, through cloud, but can only call for help. */
export const DRONE = { range: 105, speed: 90, rest: 7 } as const;
const ICE_PACE = 0.68;
const TRACK_SECONDS = 16;
const AGROUND_SECONDS = 7;
export const GHOST = { seconds: 13, wait: 24 } as const;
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
  drone: boolean;
  /** Only "last seen" on the chart until you come near it. */
  unknown: boolean;
}
/** What Renn has worked out, and where she waits. */
export interface Learned { ghost: boolean; cloud: boolean; exitX: number | null }
export interface ShipFit {
  speed: number;
  /** How far off you're noticed; above 1 is louder. */
  loud: number;
  /** Seconds added to a ghost, and how long until the next one. */
  ghostExtra?: number;
  ghostRest?: number;
  /** How fast heat fades. */
  cool?: number;
  iceHull?: boolean;
  shallowHull?: boolean;
}
export interface Setup { night: Night; learned: Learned; fit: ShipFit; extraPatrols: number; fleets: number; /** The lookout knows where every patrol is. */ lookout?: boolean }

export interface Voyage {
  readonly night: Night;
  readonly sea: Sea;
  readonly learned: Learned;
  readonly fit: ShipFit;
  readonly speed: number;
  readonly sight: number;
  readonly south: boolean;
  clouds: readonly Cloud[];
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
  /** Broken ice behind you, newest last. */
  track: ReadonlyArray<Pt & { until: number }>;
  /** Surprises still to come tonight. */
  surprises: readonly Surprise[];
  hurt: number;
}
export type SurpriseKind = "engine" | "distress" | "wind" | "stray";
/** Something the chart can't know. at is in seconds. */
export interface Surprise { at: number; kind: SurpriseKind }

export type Cover = "" | "cloud" | "fleet";
export type Meeting = "lane" | "cloud" | "fleet" | "ghost" | "open";
export type SeaEvent =
  | { kind: "satellite"; how: Meeting; at: Pt }
  | { kind: "seen" | "lost" | "board" | "found"; patrol: number; at: Pt }
  | { kind: "radar" | "reported"; at: Pt; by?: string }
  | { kind: "drone" | "aground"; at: Pt }
  | { kind: "surprise"; what: SurpriseKind; at: Pt }
  | { kind: "loaded"; stop: number; at: Pt }
  | { kind: "arrived"; at: Pt };

export const now = (v: Voyage): number => v.ticks * TICK;
export const shipAt = (v: Voyage): Sample => v.route[v.leg] ?? { x: v.sea.from.x, y: v.sea.from.y, a: Math.PI / 2, done: 0 };

// ---------- Setting up ----------
export function startVoyage(s: Setup): Voyage {
  const { night } = s;
  const sea = SEAS[night.sea];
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
    return newPatrol(beat, i * 130 + night.beat, { unknown: !s.lookout && i >= 1 && i <= night.unknown, renn: false });
  });
  for (let i = 0; i < night.drones; i += 1) patrols.push(newDrone(south, i, night.beat));
  let rennX: number | null = null;
  if (night.renn) {
    rennX = clamp(s.learned.exitX ?? 1000, 860, 1750);
    const y = south ? 965 : 585;
    const far = y + (south ? 80 : -80);
    patrols.push(newPatrol([{ x: rennX - 270, y }, { x: rennX - 250, y: far }, { x: rennX + 270, y: far }, { x: rennX + 270, y }], 0, { unknown: false, renn: true }));
  }
  const lanes: ReadonlyArray<readonly [number, 1 | -1, string]> = [[520, 1, "MV Alder"], [1000, -1, "Kestrel Bay"], [1500, 1, "Ostrava"], [2050, -1, "Lady Wren"]];
  return {
    night, sea, learned: s.learned, fit: s.fit, south, clouds, rennX,
    speed: SPEED.ship * s.fit.speed,
    sight: SIGHT.range * night.moon * s.fit.loud,
    fleets: [...sea.crowds, ...[1010, 1560, 1840].slice(0, s.fleets).map((x, i) => ({ x, y: (south ? [1010, 1180, 980] : [500, 330, 300])[i]! }))],
    ticks: 0, route: [], leg: 0, stopsDone: 0, loaded: 0, signal: true, ghost: null, ghostWait: 0, heat: 0, shield: 0, photos: 0, passes: 0, passMet: true, radarPing: 0, exitX: null, track: [], surprises: night.surprises, hurt: 0,
    patrols,
    traders: lanes.map(([x, dir, name]) => ({ x, y: sea.lane(x) + dir * 62, dir, name, speed: 34 + (x % 9), told: false })),
  };
}

function newDrone(south: boolean, i: number, beat: number): Patrol {
  const y = south ? 1180 : 400;
  const x = 1050 + i * 480;
  return newPatrol([{ x: x - 260, y: y - 170 }, { x: x + 260, y: y + 150 }, { x: x + 250, y: y - 160 }, { x: x - 250, y: y + 170 }], 90 * i + beat, { unknown: false, renn: false }, true);
}

function newPatrol(beat: readonly Pt[], offset: number, who: { unknown: boolean; renn: boolean }, drone = false): Patrol {
  const loop = walk(beat, drone ? DRONE.speed : SPEED.patrol, true);
  const p: Patrol = { x: 0, y: 0, a: 0, mode: "patrol", beat: loop, offset, target: { x: 0, y: 0 }, rejoin: 0, lost: 0, wake: 0, busy: 0, duped: false, drone, ...who };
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
  return x > 2400 ? 200 + ((x - 200) % 2200) : x;
}
/** margin below 1 asks for more cloud overhead than strictly needed. */
export function coverAt(v: Voyage, p: Pt, t: number, margin = 1): Cover {
  if (v.fleets.some((f) => dist(f, p) < 100)) return "fleet";
  return v.clouds.some((c) => depthIn(c, p, t) < margin) ? "cloud" : "";
}
/** 0 in the middle of a cloud, 1 at its edge. */
const depthIn = (c: Cloud, p: Pt, t: number): number => ((p.x - cloudX(c, t)) / (118 * c.size)) ** 2 + ((p.y - c.y) / (66 * c.size)) ** 2;
/** Icebergs are solid in the middle. */
export const BERG_CORE = 0.12;
export const hitsBerg = (v: Voyage, p: Pt, t: number): boolean => v.sea.bergs && v.clouds.some((c) => depthIn(c, p, t) < BERG_CORE);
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

/** What the chart opens with: straight to each buyer and straight home. It never works; the player bends it. */
export function firstLine(v: Voyage): Mark[] {
  const { from, to } = v.sea;
  return [{ x: from.x + 30, y: from.y, fixed: true }, ...v.night.stops.map((s, i): Mark => ({ x: s.x, y: s.y, stop: i, fixed: true })), { x: to.x, y: to.y, fixed: true }];
}
/** A sensible shape to start a search from: along the lane, out to the buyers, and back. For tests and tuning. */
export function laneLine(v: Voyage): Mark[] {
  const lane = (x: number): Mark => ({ x, y: v.sea.lane(x) });
  const mid = (a: Pt, b: Pt): Mark => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const stops = v.night.stops.map((s, i): Mark => ({ x: s.x, y: s.y, stop: i, fixed: true }));
  const between = stops.slice(1).flatMap((s, i) => [mid(stops[i]!, s), s]);
  const out = lane(900);
  const home = lane(1750);
  return [{ x: v.sea.from.x + 30, y: v.sea.from.y, fixed: true }, lane(600), out, mid(out, stops[0]!), stops[0]!, ...between, mid(stops[stops.length - 1]!, home), home, lane(2060), { x: v.sea.to.x, y: v.sea.to.y, fixed: true }];
}

/** How ice slows this ship, if this sea has any. */
export const paceOf = (v: Voyage): ((p: Pt) => number) | undefined => (v.sea.ice.length && !v.fit.iceHull ? (p) => (inIce(v.sea, p) ? ICE_PACE : 1) : undefined);

/** Turns marks into a route from where the voyage is now. Moving buyers are met where they'll be. */
export function routeOf(v: Voyage, marks: readonly Mark[]): Sample[] {
  const pace = paceOf(v);
  const out: Sample[] = [];
  let from = 0;
  let done = v.stopsDone;
  for (let i = 1; i < marks.length; i += 1) {
    const stop = marks[i]!.stop;
    if (stop === undefined && i < marks.length - 1) continue;
    const leg = marks.slice(from, i + 1).map((m): Pt => ({ x: m.x, y: m.y }));
    if (from > 0 && marks[from]!.stop !== undefined && out.length) leg[0] = { x: out[out.length - 1]!.x, y: out[out.length - 1]!.y };
    if (stop === undefined) {
      out.push(...walk(leg, v.speed, false, pace).map((s) => ({ ...s, done })));
    } else {
      const s = v.night.stops[stop]!;
      const at = (ticks: number): Pt => stopAt(s, (v.ticks + ticks) * TICK);
      let path = walk(leg, v.speed, false, pace);
      for (let tries = 0; tries < 6 && (s.vx || s.vy); tries += 1) {
        leg[leg.length - 1] = at(out.length + path.length);
        path = walk(leg, v.speed, false, pace);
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
  // Ordered to where you already are: stay there.
  v.route = route.length ? route : [shipAt(v)];
  v.leg = 0;
}

// ---------- Patrols ----------
interface Quarry extends Pt { cover: Cover; legal: boolean; quiet: boolean; hunted: boolean; shielded: boolean; ghost: Ghost | null; ticks: number; track: Voyage["track"] }

function goBack(p: Patrol): void {
  p.mode = "return";
  let near = Infinity;
  p.beat.forEach((q, i) => {
    const d = dist(q, p);
    if (d < near) { near = d; p.rejoin = i; }
  });
}

export function sightOf(v: Voyage, p: Patrol, cover: Cover, quiet = false): number {
  if (p.drone) return cover === "fleet" ? 0 : DRONE.range * (quiet ? 0.6 : 1);
  const hidden = cover === "fleet" ? 0.35 : cover === "cloud" ? (v.learned.cloud ? 0.9 : 0.45) : 1;
  return v.sight * (p.renn ? 1.1 : 1) * hidden * (quiet ? 0.5 : 1);
}

function movePatrol(v: Voyage, p: Patrol, q: Quarry): "seen" | "lost" | "board" | "drone" | null {
  p.busy = Math.max(0, p.busy - TICK);
  if (p.drone) {
    onBeat(p, q.ticks);
    if (p.busy || q.shielded || q.legal || q.ghost || dist(p, q) >= sightOf(v, p, q.cover, q.quiet)) return null;
    p.busy = DRONE.rest;
    return "drone";
  }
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
  if (q.track.length && !p.busy && (p.mode === "patrol" || p.mode === "return") && q.track.some((s) => dist(s, p) < 130)) {
    // They've crossed your broken ice, and follow it to its fresh end.
    p.mode = "look";
    p.target = { ...q.track[q.track.length - 1]! };
  }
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
    for (const i of v.sea.isles) {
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
  const free = v.patrols.filter((p) => !p.busy && !p.drone && (p.mode === "patrol" || p.mode === "return"));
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
  return { x: me.x, y: me.y, a: me.a, dir: next && next.x < me.x ? -1 : 1, left: (GHOST.seconds + (v.fit.ghostExtra ?? 0)) * (v.learned.ghost ? 0.5 : 1) };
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
  const lane = inLane(v.sea, me) && me.stop === undefined;
  const dark = !v.signal;
  v.shield = Math.max(0, v.shield - TICK);

  for (const s of v.traders) {
    s.x += s.speed * s.dir * TICK;
    if (s.x > 2280) s.x = 330;
    if (s.x < 320) s.x = 2270;
    s.y = v.sea.lane(s.x) + s.dir * 62;
    if (dark && !v.ghost && !s.told && dist(s, me) < v.sea.gossip) {
      s.told = true;
      v.heat = Math.min(100, v.heat + 18);
      events.push({ kind: "reported", at: me, by: s.name });
    }
  }
  if (dark && !lane && v.exitX === null) v.exitX = me.x;
  v.heat = clamp(v.heat + (v.signal ? (lane ? -4 * (v.fit.cool ?? 1) : 11) : -0.8 * (v.fit.cool ?? 1)) * TICK, 0, 100);
  v.radarPing = Math.max(0, v.radarPing - TICK);
  if (dark && !v.ghost && inRadar(v.sea, me)) {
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
    g.a = turn(g.a, (g.dir * Math.PI) / 2 + clamp((v.sea.lane(g.x) - g.y) / 200, -0.9, 0.9) * g.dir, TICK);
    g.x += Math.sin(g.a) * SPEED.ship * TICK;
    g.y -= Math.cos(g.a) * SPEED.ship * TICK;
    if (g.left <= 0) {
      v.ghost = null;
      v.ghostWait = GHOST.wait * (v.fit.ghostRest ?? 1);
    }
  } else v.ghostWait = Math.max(0, v.ghostWait - TICK);

  // Broken ice stays open for a while behind you
  if (v.sea.ice.length) {
    const open = v.track.filter((s) => s.until > t);
    if (v.ticks % 5 === 0 && ahead && !v.fit.iceHull && inIce(v.sea, me)) open.push({ x: me.x, y: me.y, until: t + TRACK_SECONDS });
    v.track = open;
  }
  v.hurt = Math.max(0, v.hurt - TICK);
  if (!v.hurt && ahead && ((!v.fit.shallowHull && aground(v.sea, me, t)) || hitsBerg(v, me, t))) {
    v.hurt = AGROUND_SECONDS + 6;
    v.heat = Math.min(100, v.heat + 15);
    v.route = [...Array.from({ length: AGROUND_SECONDS / TICK }, (): Sample => ({ x: me.x, y: me.y, a: me.a, done: me.done })), ...v.route.slice(v.leg)];
    v.leg = 0;
    events.push({ kind: "aground", at: me });
  }
  if (v.surprises[0] && t >= v.surprises[0].at) {
    events.push({ kind: "surprise", what: v.surprises[0].kind, at: me });
    v.surprises = v.surprises.slice(1);
  }

  const cover = coverAt(v, me, t);
  const pass = Math.floor(t / v.night.sat + 1e-9);
  if (pass > v.passes) {
    v.passes = pass;
    v.passMet = false;
  }
  const band = bandX(v, t);
  if (!v.passMet && band !== null && band >= me.x - 65) {
    v.passMet = true;
    // At the quay, under the cranes, nobody can tell one ship from another
    const docked = v.stopsDone === v.night.stops.length && v.leg === v.route.length - 1;
    const how: Meeting = v.signal || docked ? "lane" : v.ghost ? "ghost" : cover || "open";
    if (how === "open") {
      v.photos += 1;
      v.heat = Math.min(100, v.heat + 34);
      sendPatrol(v, me);
    }
    events.push({ kind: "satellite", how, at: me });
  }

  const quarry: Quarry = { x: me.x, y: me.y, cover, legal: v.signal && lane && v.heat < 100, quiet: me.quiet === true, hunted: v.heat >= 100, shielded: v.shield > 0, ghost: v.ghost, ticks: v.ticks, track: v.track };
  v.patrols.forEach((p, i) => {
    const what = movePatrol(v, p, quarry);
    if (what === "seen") v.heat = Math.min(100, v.heat + 10);
    if (what === "drone") {
      v.heat = Math.min(100, v.heat + 15);
      sendPatrol(v, me);
      events.push({ kind: "drone", at: me });
    } else if (what) events.push({ kind: what, patrol: i, at: me });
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
  return next !== undefined && inLane(v.sea, next) && next.stop === undefined && !v.ghost;
};

// ---------- Forecasts ----------
export interface Forecast {
  satellites: Array<{ t: number; at: Pt; how: Meeting }>;
  seen: Array<{ t: number; at: Pt; renn: boolean }>;
  boarded: { t: number; at: Pt } | null;
  radar: boolean;
  rocks: boolean;
  /** Running onto a dry sandbank or an iceberg. */
  ground: Array<{ t: number; at: Pt }>;
  drones: Array<{ t: number; at: Pt }>;
  /** Satellites that catch you in the open. */
  open: number;
  /** Still being chased when the forecast ends. */
  chased: boolean;
  seconds: number;
  /** Positions of the patrols you know about, tick by tick: x, y, heading, mode. */
  /** Where you are at each tick; longer than the line if you run aground. */
  ship: Sample[];
  trace: Array<Array<readonly [number, number, number, PatrolMode]>>;
}

/** Sails a copy of the night along a route, against every patrol you know about. */
export function forecast(v: Voyage, route: readonly Sample[], withGhost = false, keepTrace = true): Forecast {
  const copy: Voyage = { ...v, route: route.length ? route : [shipAt(v)], leg: 0, ghost: v.ghost && { ...v.ghost }, patrols: v.patrols.filter((p) => !p.unknown).map((p) => ({ ...p })), traders: v.traders.map((s) => ({ ...s })), surprises: [] };
  if (withGhost) castGhost(copy);
  const f: Forecast = { satellites: [], seen: [], boarded: null, radar: false, rocks: route.some((s) => onRocks(v.sea, s)), ground: [], drones: [], open: 0, chased: false, seconds: 0, ship: [], trace: [] };
  // Running aground makes the trip longer than the line, so sail until it really ends.
  for (let idle = 0; idle < 20; idle += copy.leg >= copy.route.length - 1 ? 1 : 0) {
    copy.signal = carefulSignal(copy);
    f.seconds = now(copy) - now(v);
    if (keepTrace) f.ship.push(shipAt(copy));
    if (keepTrace) f.trace.push(copy.patrols.map((p) => [p.x, p.y, p.a, p.mode] as const));
    for (const e of tick(copy)) {
      const t = now(copy);
      const at = { x: e.at.x, y: e.at.y };
      if (e.kind === "satellite") {
        f.satellites.push({ t, at, how: e.how });
        if (e.how === "open") f.open += 1;
      } else if (e.kind === "seen") f.seen.push({ t, at, renn: copy.patrols[e.patrol]!.renn });
      else if (e.kind === "radar") f.radar = true;
      else if (e.kind === "aground") f.ground.push({ t, at });
      else if (e.kind === "drone") f.drones.push({ t, at });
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
  (f.boarded ? 130 - Math.min(60, f.boarded.t) : 0) + (f.chased ? 12 : 0) + f.open * 18 + f.seen.length * 14 + (f.radar ? 25 : 0) + (f.rocks ? 1000 : 0) + f.ground.length * 22 + f.drones.length * 12 + f.seconds * 0.3;
export const isClean = (f: Forecast): boolean => !f.boarded && !f.open && !f.seen.length && !f.radar && !f.rocks && !f.ground.length && !f.drones.length;

// ---------- Surprises ----------
/** Nurse a sick engine: the rest of the trip takes a quarter longer. */
export function limp(v: Voyage): void {
  const rest = v.route.slice(v.leg);
  setRoute(v, rest.flatMap((s, i) => (i % 4 === 0 && s.stop === undefined ? [s, s] : [s])));
}
/** Stop and mend it: dead in the water, and quiet. */
export function mend(v: Voyage, seconds: number): void {
  const me = shipAt(v);
  setRoute(v, [...Array.from({ length: Math.round(seconds / TICK) }, (): Sample => ({ x: me.x, y: me.y, a: me.a, done: me.done, quiet: true })), ...v.route.slice(v.leg)]);
}
/** The wind gets up: every cloud moves faster from here on. */
export function windUp(v: Voyage, by: number): void {
  const t = now(v);
  v.clouds = v.clouds.map((c) => {
    const faster = c.v * by + 4;
    return { ...c, v: faster, x0: cloudX(c, t) - faster * t };
  });
}
/** A patrol nobody knew about, off its beat and ahead of you. */
export function stray(v: Voyage): void {
  const me = shipAt(v);
  const ahead = v.route[Math.min(v.leg + 110, v.route.length - 1)]!;
  const y = v.south ? 1180 : 360;
  const x = clamp(ahead.x + 260, 900, 2000);
  const p = newPatrol([{ x: x - 160, y: y - 80 }, { x: x + 160, y: y - 70 }, { x: x + 150, y: y + 90 }, { x: x - 150, y: y + 90 }], 0, { unknown: false, renn: false });
  p.offset = -v.ticks + Math.round(me.x) % 60;
  v.patrols.push(p);
}

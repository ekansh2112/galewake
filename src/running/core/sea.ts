// Geography as data, and the small geometry helpers every rule uses.
// World units are the same as on screen at zoom 1. Time runs in ticks of a tenth of a second.

export const TICK = 0.1;
export const WORLD = { w: 2600, h: 1500 } as const;
export const LANE_HALF = 92;

export interface Pt {
  x: number;
  y: number;
}

/** Where a ship is for one tick, and what it's doing there. */
export interface Sample extends Pt {
  /** Heading: 0 is up, clockwise. */
  a: number;
  /** Index of the stop being served while loading. */
  stop?: number;
  /** Engines cut. */
  quiet?: boolean;
  /** How many stops lie behind this point of the route. */
  done: number;
}

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Math.sqrt, not Math.hypot: forecasts call this millions of times and hypot is far slower. */
export function dist(a: Pt, b: Pt): number {
  const x = a.x - b.x;
  const y = a.y - b.y;
  return Math.sqrt(x * x + y * y);
}
export const heading = (from: Pt, to: Pt): number => Math.atan2(to.x - from.x, -(to.y - from.y));

/** Signed smallest turn from a to b. */
export const angleTo = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};
export const turn = (a: number, b: number, max: number): number => a + clamp(angleTo(a, b), -max, max);

export interface Port extends Pt { name: string }
/** A sandbank: you can cross it at high water and run aground at low water. */
export interface Shoal extends Pt { r: number; phase: number }
/** Pack ice: half speed, and the broken water behind you can be followed. */
export interface Ice extends Pt { rx: number; ry: number }
export type SeaId = "strait" | "shallows" | "ice" | "ring";
export interface Sea {
  id: SeaId;
  name: string;
  isles: ReadonlyArray<Pt & { r: number }>;
  /** Middle of the shipping lane at x. */
  lane(x: number): number;
  from: Port;
  to: Port;
  /** Ports spot any ship with no signal inside this range. */
  radar: number;
  /** How close honest ships must be to report you. */
  gossip: number;
  shoals: readonly Shoal[];
  ice: readonly Ice[];
  /** Crowds of boats that hide a dark ship. */
  crowds: readonly Pt[];
  /** Icebergs hide you like cloud does, but are solid in the middle. */
  bergs: boolean;
}

export const TIDE = 36;
/** Water over a sandbank, from -1 (dry) to 1. */
export const tideOver = (s: Shoal, t: number): number => Math.sin((t / TIDE + s.phase) * Math.PI * 2);
export const isDry = (s: Shoal, t: number): boolean => tideOver(s, t) < -0.1;
export const aground = (sea: Sea, p: Pt, t: number): boolean => sea.shoals.some((s) => isDry(s, t) && dist(s, p) < s.r);
export const inIce = (sea: Sea, p: Pt): boolean => sea.ice.some((i) => ((p.x - i.x) / i.rx) ** 2 + ((p.y - i.y) / i.ry) ** 2 < 1);
export const inLane = (sea: Sea, p: Pt): boolean => Math.abs(p.y - sea.lane(p.x)) < LANE_HALF || p.x < sea.from.x + 60 || p.x > sea.to.x - 60;
export const inRadar = (sea: Sea, p: Pt): boolean => dist(p, sea.from) < sea.radar || dist(p, sea.to) < sea.radar;
export const onRocks = (sea: Sea, p: Pt): boolean => sea.isles.some((i) => dist(p, i) < i.r + 27);

/**
 * Rounds the corners of a drawn line (Chaikin), then walks it, one point per tick. pace slows
 * the ship down in places.
 */
export function walk(points: readonly Pt[], speed: number, closed = false, pace?: (p: Pt) => number): Array<Pt & { a: number }> {
  let line = [...points];
  for (let pass = 0; pass < 3; pass += 1) {
    const cut: Pt[] = [];
    const last = closed ? line.length : line.length - 1;
    for (let i = 0; i < last; i += 1) {
      const a = line[i]!;
      const b = line[(i + 1) % line.length]!;
      cut.push({ x: lerp(a.x, b.x, 0.25), y: lerp(a.y, b.y, 0.25) }, { x: lerp(a.x, b.x, 0.75), y: lerp(a.y, b.y, 0.75) });
    }
    line = closed ? cut : [line[0]!, ...cut, line[line.length - 1]!];
  }
  if (closed) line.push(line[0]!);
  const out: Array<Pt & { a: number }> = [];
  const stride = speed * TICK;
  let over = 0;
  for (let i = 0; i < line.length - 1; i += 1) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const len = dist(a, b);
    if (len === 0) continue;
    const face = heading(a, b);
    let u = over;
    while (u < len) {
      const p = { x: lerp(a.x, b.x, u / len), y: lerp(a.y, b.y, u / len), a: face };
      out.push(p);
      u += pace ? stride * pace(p) : stride;
    }
    over = u - len;
  }
  return out;
}

/** Small seeded random source, so a night is the same for everyone and every test. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The Strait: fixed geography and the small geometry helpers every rule uses.
// World units are the same as on screen at zoom 1. Time runs in ticks of a tenth of a second.

export const TICK = 0.1;
export const WORLD = { w: 2600, h: 1500 } as const;
export const PORT_A = { x: 270, y: 790 } as const;
export const PORT_B = { x: 2330, y: 740 } as const;
/** Ports spot any ship with no signal inside this range. */
export const RADAR = 560;
export const LANE_HALF = 92;
export const ISLES = [
  { x: 760, y: 420, r: 74 },
  { x: 1740, y: 480, r: 88 },
  { x: 860, y: 1130, r: 82 },
  { x: 1690, y: 1160, r: 66 },
  { x: 1230, y: 590, r: 40 },
] as const;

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

export const laneY = (x: number): number => 770 + Math.sin(x / 420) * 46;
export const inLane = (p: Pt): boolean => Math.abs(p.y - laneY(p.x)) < LANE_HALF || p.x < 330 || p.x > 2270;
export const inRadar = (p: Pt): boolean => dist(p, PORT_A) < RADAR || dist(p, PORT_B) < RADAR;
export const onRocks = (p: Pt): boolean => ISLES.some((i) => dist(p, i) < i.r + 27);

/** Rounds the corners of a drawn line (Chaikin), then walks it at a steady speed, one point per tick. */
export function walk(points: readonly Pt[], speed: number, closed = false): Array<Pt & { a: number }> {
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
    for (; u < len; u += stride) out.push({ x: lerp(a.x, b.x, u / len), y: lerp(a.y, b.y, u / len), a: face });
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

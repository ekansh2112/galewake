export interface MistSample {
  revealed: boolean;
  nearFog: boolean;
  distToShip: number;
  visionRadius: number;
  distToRevealEdge: number;
  cellSize: number;
}

export interface MistStamp {
  alpha: number;
  scale: number;
  edge: boolean;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Smooth shroud from distance to revealed water, so the fog edge is not a cell staircase. */
export function mistFieldDensity(
  nearestRevealed: number,
  nearestFog: number,
  distToShip: number,
  visionRadius: number,
  cellSize: number,
): number {
  const lantern = 1 - smoothstep(visionRadius * 0.72, visionRadius * 1.35, distToShip);
  if (nearestRevealed <= cellSize * 0.92) {
    const fringe = 1 - smoothstep(cellSize * 0.15, cellSize * 1.15, nearestFog);
    return Math.max(0, fringe * 0.38 * (1 - lantern * 0.4));
  }
  const open = smoothstep(cellSize * 0.78, cellSize * 2.35, nearestRevealed);
  return Math.max(0, open * (1 - lantern * 0.55));
}

/** 0 is clear water, 1 is deep unexplored shroud. */
export function mistDensity(sample: MistSample): number {
  const lantern = 1 - smoothstep(sample.visionRadius * 0.62, sample.visionRadius * 1.28, sample.distToShip);
  if (sample.revealed) {
    if (!sample.nearFog) return 0;
    const fringe = 1 - smoothstep(0, sample.cellSize * 1.35, sample.distToRevealEdge);
    return Math.max(0, fringe * 0.42 * (1 - lantern * 0.55));
  }
  const fromClear = smoothstep(sample.cellSize * 0.15, sample.cellSize * 2.4, sample.distToRevealEdge);
  const deep = 0.58 + fromClear * 0.42;
  return Math.max(0.18, deep * (1 - lantern * 0.72));
}

const BAYER8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
] as const;

export function bayer8(x: number, y: number): number {
  return BAYER8[y & 7]?.[x & 7] ?? 0;
}

const DEEP = [
  [9, 26, 40],
  [14, 37, 56],
  [21, 51, 74],
] as const;

const EDGE = [
  [30, 68, 94],
  [46, 92, 120],
  [90, 140, 166],
] as const;

/** Navy shroud in deep fog, translucent sea-mist on the feathered edge. */
export function fogViewColor(density: number, bayer: number): readonly [number, number, number, number] {
  if (density < 0.06) return [0, 0, 0, 0];
  const threshold = (bayer + 0.5) / 64;
  if (density < 0.9 && density < 0.18 + threshold * 0.72) return [0, 0, 0, 0];
  const color =
    density > 0.9 ? (threshold > 0.72 ? DEEP[1] : DEEP[0])
    : density > 0.72 ? DEEP[2]
    : density > 0.5 ? EDGE[0]
    : density > 0.3 ? EDGE[1]
    : EDGE[2];
  const alpha = density > 0.88 ? 250 : Math.round(Math.min(0.78, 0.32 + density * 0.55) * 255);
  return [color[0], color[1], color[2], alpha];
}

export function mistStamp(sample: MistSample, hash: number): MistStamp | null {
  const density = mistDensity(sample);
  if (density < 0.04) return null;
  const edge = density < 0.78;
  const wobble = ((hash >>> 8) & 255) / 255;
  return {
    alpha: edge ? 0.35 + density * 0.4 : 0.72 + density * 0.26,
    scale: (edge ? 1.35 : 1.85) + wobble * 0.45 + density * 0.25,
    edge,
  };
}

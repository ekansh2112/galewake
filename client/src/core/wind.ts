export const WIND_BOOST = 1.55;
export const WIND_WIDTH = 34;

export interface WindStream {
  id: string;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  boost: number;
}

export const WIND_STREAMS: WindStream[] = [
  { id: "wind:ember", name: "Caldera Gale", x1: 92, y1: -78, x2: 548, y2: -548, width: WIND_WIDTH, boost: WIND_BOOST },
  { id: "wind:wreck", name: "Graveyard Reach", x1: -92, y1: -78, x2: -548, y2: -548, width: WIND_WIDTH, boost: WIND_BOOST },
  { id: "wind:storm", name: "Squall Lane", x1: -92, y1: 86, x2: -548, y2: 548, width: WIND_WIDTH, boost: WIND_BOOST },
  { id: "wind:dread", name: "Atoll Run", x1: 92, y1: 86, x2: 548, y2: 548, width: WIND_WIDTH, boost: WIND_BOOST },
  { id: "wind:harbor", name: "Harbor Throat", x1: 28, y1: 118, x2: 86, y2: -42, width: 28, boost: WIND_BOOST },
];

export function streamLength(stream: WindStream): number {
  return Math.hypot(stream.x2 - stream.x1, stream.y2 - stream.y1);
}

export function streamAngle(stream: WindStream): number {
  return Math.atan2(stream.y2 - stream.y1, stream.x2 - stream.x1);
}

export function streamMidpoint(stream: WindStream): { x: number; y: number } {
  return { x: (stream.x1 + stream.x2) / 2, y: (stream.y1 + stream.y2) / 2 };
}

export function distToSegment(px: number, py: number, stream: WindStream): number {
  const dx = stream.x2 - stream.x1;
  const dy = stream.y2 - stream.y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - stream.x1) * dx + (py - stream.y1) * dy) / len2));
  return Math.hypot(px - (stream.x1 + dx * t), py - (stream.y1 + dy * t));
}

export function windStreamAt(x: number, y: number, streams: WindStream[] = WIND_STREAMS): WindStream | null {
  let best: WindStream | null = null;
  let bestDist = Infinity;
  for (const stream of streams) {
    const dist = distToSegment(x, y, stream);
    if (dist <= stream.width * 0.5 && dist < bestDist) {
      best = stream;
      bestDist = dist;
    }
  }
  return best;
}

export function windBoostAt(x: number, y: number, streams: WindStream[] = WIND_STREAMS): number {
  return windStreamAt(x, y, streams)?.boost ?? 1;
}

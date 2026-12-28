/** Screen-space tip offset for a compass bearing. 0 is east, -PI/2 is north. */
export function compassNeedleTip(bearingRad: number, length: number): { x: number; y: number } {
  return {
    x: Math.cos(bearingRad) * length,
    y: Math.sin(bearingRad) * length,
  };
}

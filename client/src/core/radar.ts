/** Canvas arrow is drawn pointing up. World heading 0 is +X (east). */
export function radarHeadingRotation(heading: number): number {
  return heading + Math.PI / 2;
}

export function radarOffset(
  player: { x: number; y: number },
  blip: { x: number; y: number },
  scale: number,
): { x: number; y: number } {
  return { x: (blip.x - player.x) * scale, y: (blip.y - player.y) * scale };
}

export function radarBlipColor(kind: string): string {
  if (kind === "harbor") return "#34d399";
  if (kind === "fort") return "#ef4444";
  if (kind === "conquered") return "#2dd4bf";
  if (kind === "loot") return "#f5b73b";
  if (kind === "rival" || kind === "raider") return "#fb7185";
  if (kind === "player") return "#67e8f9";
  if (kind === "convoy") return "#f5b73b";
  if (kind === "repair") return "#34d399";
  if (kind === "kraken") return "#a78bfa";
  return "#e2e8f0";
}

export type BiomeId = "sunlit_shoals" | "redwake_archipelago" | "emerald_atolls" | "iron_bastion";

export interface SeaBiome {
  id: BiomeId;
  name: string;
  minDist: number;
  maxDist: number;
  stars: 1 | 2 | 3;
}

export const SEA_BIOMES: SeaBiome[] = [
  { id: "sunlit_shoals", name: "Sunlit Shoals", minDist: 0, maxDist: 280, stars: 1 },
  { id: "redwake_archipelago", name: "Redwake Archipelago", minDist: 280, maxDist: 650, stars: 2 },
  { id: "emerald_atolls", name: "Emerald Atolls", minDist: 650, maxDist: 1050, stars: 2 },
  { id: "iron_bastion", name: "Iron Bastion Reach", minDist: 1050, maxDist: Infinity, stars: 3 },
];

export function biomeAt(x: number, y: number): SeaBiome {
  const dist = Math.hypot(x, y);
  if (dist < 280) return SEA_BIOMES[0]!;
  if (dist < 650) return SEA_BIOMES[1]!;
  if (dist < 1050) return SEA_BIOMES[2]!;
  return SEA_BIOMES[3]!;
}

export function biomeNameAt(x: number, y: number): string {
  return biomeAt(x, y).name;
}

export type IslandSilhouette = "sandbar" | "watch" | "stack" | "crescent" | "ring" | "citadel";

export function silhouetteFor(biome: BiomeId, roll: number): IslandSilhouette {
  if (biome === "sunlit_shoals") return roll < 0.45 ? "sandbar" : "watch";
  if (biome === "redwake_archipelago") return roll < 0.5 ? "stack" : "watch";
  if (biome === "emerald_atolls") return roll < 0.55 ? "crescent" : "ring";
  return roll < 0.4 ? "citadel" : "stack";
}

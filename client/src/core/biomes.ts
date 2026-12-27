import { regionAt, REGIONS, type RegionId } from "./archipelago";

export type BiomeId = RegionId;

export interface SeaBiome {
  id: BiomeId;
  name: string;
  minDist: number;
  maxDist: number;
  stars: 1 | 2 | 3;
}

export const SEA_BIOMES: SeaBiome[] = REGIONS.map((region, index) => ({
  id: region.id,
  name: region.name,
  minDist: index * 280,
  maxDist: index === REGIONS.length - 1 ? Infinity : (index + 1) * 280,
  stars: region.id === "dreadspire_atoll" ? 3 : region.id === "sunlit_shallows" ? 1 : 2,
}));

export function biomeAt(x: number, y: number): SeaBiome {
  const region = regionAt(x, y);
  return SEA_BIOMES.find((biome) => biome.id === region.id) ?? SEA_BIOMES[0]!;
}

export function biomeNameAt(x: number, y: number): string {
  return biomeAt(x, y).name;
}

export type IslandSilhouette = "sandbar" | "watch" | "stack" | "crescent" | "ring" | "citadel";

export function silhouetteFor(biome: BiomeId, roll: number): IslandSilhouette {
  if (biome === "sunlit_shallows") return roll < 0.45 ? "sandbar" : "watch";
  if (biome === "ember_caldera") return roll < 0.5 ? "stack" : "citadel";
  if (biome === "wreckers_graveyard") return roll < 0.55 ? "stack" : "sandbar";
  if (biome === "storm_belt") return roll < 0.5 ? "crescent" : "ring";
  return roll < 0.4 ? "citadel" : "watch";
}

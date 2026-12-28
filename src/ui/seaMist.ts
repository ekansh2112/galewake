import Phaser from "phaser";

export { fogViewColor, mistDensity, mistStamp } from "./seaMistMath";
export type { MistSample, MistStamp } from "./seaMistMath";

export const SEA_MIST_KEYS = ["px_sea_mist_a", "px_sea_mist_b", "px_sea_mist_c"] as const;
export const SEA_MIST_EDGE_KEYS = ["px_sea_mist_edge_a", "px_sea_mist_edge_b", "px_sea_mist_edge_c"] as const;
export const SEA_FOG_VIEW_KEY = "px_sea_fog_view";
export const SEA_GLINT_KEY = "px_sea_glint";
export const SEA_FOG_VIEW_WIDTH = 640;
export const SEA_FOG_VIEW_HEIGHT = 360;

const MIST_SIZE = 64;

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

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function registerSeaMistTextures(scene: Phaser.Scene): void {
  SEA_MIST_KEYS.forEach((key, variant) => bakeMist(scene, key, variant, false));
  SEA_MIST_EDGE_KEYS.forEach((key, variant) => bakeMist(scene, key, variant, true));
  bakeGlint(scene);
}

function bakeMist(scene: Phaser.Scene, key: string, variant: number, edge: boolean): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, MIST_SIZE, MIST_SIZE);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  const image = ctx.createImageData(MIST_SIZE, MIST_SIZE);
  const cx = (MIST_SIZE - 1) / 2;
  const cy = (MIST_SIZE - 1) / 2;
  for (let y = 0; y < MIST_SIZE; y += 1) {
    for (let x = 0; x < MIST_SIZE; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const angle = Math.atan2(dy, dx);
      const lobe =
        0.78 +
        0.13 * Math.sin(angle * 2 + variant * 1.7) +
        0.08 * Math.sin(angle * 3 - variant * 1.1) +
        0.05 * Math.sin(angle * 5 + variant * 0.8);
      const radius = Math.hypot(dx, dy) / (30 * lobe);
      let cover = 1 - smoothstep(edge ? 0.38 : 0.62, 1.06, radius);
      const threshold = ((BAYER8[y & 7]?.[x & 7] ?? 0) + 0.5) / 64;
      if (radius > (edge ? 0.42 : 0.7) && cover < threshold) cover = 0;
      else if (radius > 0.7 && cover < 0.45 + threshold * 0.4) cover *= 0.35;
      if (edge) cover *= 0.82;
      const palette = edge || radius >= 0.58 ? EDGE : DEEP;
      const band = radius < 0.34 ? 0 : radius < 0.62 ? 1 : 2;
      const color = palette[Math.min(band, palette.length - 1)] ?? EDGE[0];
      const i = (y * MIST_SIZE + x) * 4;
      image.data[i] = color[0];
      image.data[i + 1] = color[1];
      image.data[i + 2] = color[2];
      image.data[i + 3] = Math.round(Math.max(0, Math.min(1, cover)) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function bakeGlint(scene: Phaser.Scene): void {
  if (scene.textures.exists(SEA_GLINT_KEY)) return;
  const texture = scene.textures.createCanvas(SEA_GLINT_KEY, 12, 4);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 12, 4);
  ctx.fillStyle = "#6eafc0";
  ctx.fillRect(1, 1, 8, 1);
  ctx.fillStyle = "#9fd0dc";
  ctx.fillRect(3, 2, 5, 1);
  ctx.fillStyle = "#4f8ea0";
  ctx.fillRect(8, 1, 3, 1);
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

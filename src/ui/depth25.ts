import Phaser from "phaser";
import type { DayNight } from "../core/dayNight";

/**
 * 2.5D art helpers: ships built from stacked slices, soft light, cloud puffs and the night shade.
 * Everything is drawn from tiny canvases at load, so nothing new is downloaded.
 */

export const GLOW_KEY = "d25_glow";
export const BLOB_KEY = "d25_blob";
export const CLOUD_KEY = "d25_cloud";
/** The night shade sits under the HUD (1000+) and over the world; lights go just above it. */
export const NIGHT_DEPTH = 900;
export const LIGHT_DEPTH = 905;

export type ShipKind = "player" | "marine" | "hunter";
const SLICE_W = 14;
const SLICE_H = 26;
export const SHIP_SLICES = 20;
const SHIP_SCALE = 4;

const SHIP_COLORS: Record<ShipKind, { hull: string; hullDark: string; deck: string; rail: string; sail: string; sailShade: string; flag: string }> = {
  player: { hull: "#7a4f2c", hullDark: "#55351c", deck: "#c08a4e", rail: "#e0aa6a", sail: "#fff6e0", sailShade: "#e0d2b0", flag: "#ffd23f" },
  marine: { hull: "#2b3a55", hullDark: "#1c273b", deck: "#9aa8b8", rail: "#c6d0dc", sail: "#e8f0ff", sailShade: "#b9c6dd", flag: "#2f5fd0" },
  hunter: { hull: "#352c2a", hullDark: "#1b1035", deck: "#4a3f3c", rail: "#6b5d58", sail: "#d23b3b", sailShade: "#9e2525", flag: "#111111" },
};

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex?.getContext();
  if (!tex || !ctx) return null;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
  return tex;
}

export function ensureDepthArt(scene: Phaser.Scene): void {
  canvasTexture(scene, GLOW_KEY, 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  canvasTexture(scene, BLOB_KEY, 32, 16, (c) => {
    c.fillStyle = "#000";
    c.beginPath();
    c.ellipse(16, 8, 15, 7, 0, 0, Math.PI * 2);
    c.fill();
  });
  canvasTexture(scene, CLOUD_KEY, 48, 22, (c) => {
    const puff = (x: number, y: number, r: number, col: string) => {
      c.fillStyle = col;
      for (let yy = -r; yy <= r; yy += 1) {
        const w = Math.round(Math.sqrt(r * r - yy * yy));
        c.fillRect(x - w, y + yy, w * 2, 1);
      }
    };
    const puffs: Array<[number, number, number]> = [[12, 12, 7], [22, 9, 9], [34, 11, 8], [40, 14, 5]];
    for (const [x, y, r] of puffs) puff(x, y + 1, r, "#c9dbe6");
    for (const [x, y, r] of puffs) puff(x, y, r, "#ffffff");
  });
  for (const kind of Object.keys(SHIP_COLORS) as ShipKind[]) shipSlices(scene, kind);
}

/** A tiny voxel ship, one 14x26 slice per height step, bow at the top. */
function shipSlices(scene: Phaser.Scene, kind: ShipKind): void {
  const key = `d25_ship_${kind}`;
  const col = SHIP_COLORS[kind];
  const tex = canvasTexture(scene, key, SLICE_W * SHIP_SLICES, SLICE_H, (c) => {
    const px = (i: number, x: number, y: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(i * SLICE_W + x, y, 1, 1);
    };
    const half = (y: number) => (y < 8 ? 0.8 + y * 0.72 : y > 22 ? 5.6 : 6.4);
    for (let i = 0; i < SHIP_SLICES; i += 1) {
      for (let y = 0; y < SLICE_H; y += 1) {
        const hw = half(y);
        for (let x = 0; x < SLICE_W; x += 1) {
          const dx = Math.abs(x + 0.5 - 7);
          const w = hw * (0.8 + i * 0.05);
          if (i <= 1 && dx < hw * 0.55) px(i, x, y, col.hullDark);
          else if (i >= 2 && i <= 4 && dx < w) px(i, x, y, dx > w - 1.2 ? col.hullDark : col.hull);
          else if (i === 5 && dx < hw) px(i, x, y, dx > hw - 1.1 ? col.rail : y % 3 ? col.deck : col.hullDark);
          else if (i === 6 && dx < hw && dx > hw - 1.1) px(i, x, y, col.rail);
        }
      }
      if (i >= 6 && i <= 8) for (let y = 19; y < 25; y += 1) for (let x = 3; x < 11; x += 1) px(i, x, y, i === 8 ? col.hull : col.hullDark);
      if (i === 8) {
        px(i, 6, 25, "#ffe08a");
        px(i, 7, 25, "#ffe08a");
      }
      if (i === 4) for (const [x, y] of [[0, 12], [13, 12], [0, 16], [13, 16]] as const) px(i, x, y, "#24262e");
      if (i >= 6 && i <= 18) px(i, 7, 12, "#4a2e18");
      if (i >= 9 && i <= 17) {
        const top = i >= 15;
        const x0 = top ? 4 : 1;
        const x1 = top ? 10 : 13;
        for (let x = x0; x <= x1; x += 1) {
          const u = (x - 7) / ((x1 - x0) / 2 + 0.5);
          px(i, x, 12 - Math.round(2.2 * (1 - u * u)), i === 9 || i === 14 || i === 17 ? col.sailShade : col.sail);
        }
      }
      if (i === 19) for (const [x, y] of [[7, 12], [8, 12], [8, 13], [9, 13]] as const) px(i, x, y, col.flag);
    }
  });
  if (!tex) return;
  for (let i = 0; i < SHIP_SLICES; i += 1) if (!tex.has(String(i))) tex.add(String(i), 0, i * SLICE_W, 0, SLICE_W, SLICE_H);
}

/**
 * A ship drawn as 20 stacked slices, each lifted a few pixels above the last. Turned and
 * rolled together, the stack reads as a small 3D model while staying pixel art.
 */
export class StackedShip {
  private readonly layers: Phaser.GameObjects.Image[];
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly lamp: Phaser.GameObjects.Image;
  private turnRate = 0;
  private lastRotation: number | null = null;

  constructor(
    scene: Phaser.Scene,
    kind: ShipKind,
    depth: number,
    private readonly size = 1,
  ) {
    this.shadow = scene.add.image(0, 0, BLOB_KEY).setAlpha(0.26).setScale(2 * size, 3.4 * size).setDepth(depth - 0.5);
    this.layers = Array.from({ length: SHIP_SLICES }, (_, i) =>
      scene.add.image(0, 0, `d25_ship_${kind}`, String(i)).setScale(SHIP_SCALE * size).setDepth(depth + i * 0.01),
    );
    this.lamp = scene.add.image(0, 0, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc860).setAlpha(0).setDepth(LIGHT_DEPTH);
  }

  /** rotation is the sprite rotation (0 = bow up); time in ms. */
  pose(x: number, y: number, rotation: number, timeMs: number, dtMs: number, night: number, alpha = 1, sink = 0): void {
    if (this.lastRotation !== null && dtMs > 0) {
      const turn = Phaser.Math.Angle.Wrap(rotation - this.lastRotation) / (dtMs / 1000);
      this.turnRate += (turn - this.turnRate) * Math.min(1, dtMs / 200);
    }
    this.lastRotation = rotation;
    const t = timeMs / 1000;
    const lift = SHIP_SCALE * this.size;
    const bob = Math.sin(t * 2.1 + x * 0.01) * 2.5;
    const roll = Math.sin(t * 1.6 + y * 0.01) * 0.35 - Phaser.Math.Clamp(this.turnRate, -2, 2) * 0.5 + sink * 2;
    // Roll leans the top of the stack sideways, across the heading.
    const ax = Math.cos(rotation);
    const ay = Math.sin(rotation);
    this.layers.forEach((layer, i) => {
      const h = i * lift * (1 - sink) - sink * 30 + bob * (i / SHIP_SLICES);
      layer.setPosition(x + ax * roll * i * 0.9, y - h + ay * roll * i * 0.9);
      layer.setRotation(rotation);
      layer.setAlpha(alpha * (1 - sink * 0.8));
      layer.setVisible(sink < 0.98 || i < 4);
    });
    this.shadow.setPosition(x + 10, y + 14).setRotation(rotation).setAlpha(0.26 * alpha);
    // The stern lantern: the stern lies 44 px behind the bow-up centre, turned with the ship.
    this.lamp.setPosition(x - Math.sin(rotation) * 44 * this.size, y + Math.cos(rotation) * 44 * this.size - 26).setAlpha(night * 0.9 * alpha).setScale(1.4 + Math.sin(t * 6) * 0.08);
  }

  setVisible(visible: boolean): void {
    for (const l of this.layers) l.setVisible(visible);
    this.shadow.setVisible(visible);
    this.lamp.setVisible(visible);
  }

  destroy(): void {
    for (const l of this.layers) l.destroy();
    this.shadow.destroy();
    this.lamp.destroy();
  }
}

/** A dark blue wash for night and a warm one for dusk, fixed to the screen under the HUD. */
export class NightShade {
  private readonly dark: Phaser.GameObjects.Rectangle;
  private readonly warm: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    this.dark = scene.add.rectangle(0, 0, width, height, 0x0b1836, 1).setOrigin(0).setScrollFactor(0).setDepth(NIGHT_DEPTH).setAlpha(0);
    this.warm = scene.add
      .rectangle(0, 0, width, height, 0xff8a4a, 1)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(NIGHT_DEPTH + 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
  }

  update(dn: DayNight): void {
    this.dark.setAlpha(dn.night * 0.58);
    this.warm.setAlpha(dn.dusk * 0.1);
  }
}

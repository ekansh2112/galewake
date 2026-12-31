import Phaser from "phaser";
import type { DayNight } from "../core/dayNight";
import { ISLANDS } from "../core/worldData";
import { BLOB_KEY, CLOUD_KEY, GLOW_KEY, LIGHT_DEPTH, NightShade, ensureDepthArt } from "../ui/depth25";

const SEA = "sea";
const ART = 3;
/** Cliff rows under each island's top, in art pixels. */
const CLIFF_ROWS = 6;

/**
 * The 2.5D layer of the open sea: islands raised on cliffs, clouds high above their
 * shadows, gulls wheeling over the ship, island lights and the night shade.
 */
export class SeaDepth {
  private readonly clouds: Array<{ cloud: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; x: number; y: number }> = [];
  private readonly gulls: Array<{ gull: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; phase: number }> = [];
  private readonly lamps: Phaser.GameObjects.Image[] = [];
  private readonly shade: NightShade;

  constructor(private readonly scene: Phaser.Scene) {
    ensureDepthArt(scene);
    for (const island of ISLANDS) {
      const frame = scene.textures.getFrame(SEA, `island_${island.id}`);
      if (!frame) continue;
      // Small warm window lights in the island's town after dark.
      for (let k = 0; k < 4; k += 1) {
        const lx = island.position.x + (k - 1.5) * frame.cutWidth * 0.42;
        const ly = island.position.y - frame.cutHeight * 0.25 + ((k * 5) % 3) * 24;
        this.lamps.push(
          scene.add.image(lx, ly, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb84a).setScale(0.9).setAlpha(0).setDepth(LIGHT_DEPTH),
        );
      }
    }
    const start = { x: 3200, y: 3200 };
    for (let k = 0; k < 9; k += 1) {
      const x = start.x - 1500 + k * 380;
      const y = start.y - 900 + ((k * 7) % 5) * 420;
      const shadow = scene.add.image(x, y, BLOB_KEY).setScale(7, 4.5).setAlpha(0.12).setDepth(14);
      const cloud = scene.add.image(x, y, CLOUD_KEY).setScale(5).setAlpha(0.9).setDepth(880);
      this.clouds.push({ cloud, shadow, x, y });
    }
    for (let k = 0; k < 3; k += 1) {
      this.gulls.push({
        gull: scene.add.image(0, 0, "world", "gull0").setScale(ART).setDepth(885),
        shadow: scene.add.image(0, 0, BLOB_KEY).setScale(0.6, 0.4).setAlpha(0.22).setDepth(14),
        phase: k * 2.1,
      });
    }
    this.shade = new NightShade(scene);
  }

  update(timeMs: number, dtMs: number, shipX: number, shipY: number, dn: DayNight): void {
    const t = timeMs / 1000;
    const cam = this.scene.cameras.main;
    const mid = cam.midPoint;
    for (const c of this.clouds) {
      c.x += (dtMs / 1000) * 22;
      // Clouds stay within reach of the ship: one that drifts too far comes round again.
      if (c.x - shipX > 1700) c.x -= 3400;
      if (shipX - c.x > 1700) c.x += 3400;
      if (c.y - shipY > 1300) c.y -= 2600;
      if (shipY - c.y > 1300) c.y += 2600;
      c.shadow.setPosition(c.x, c.y);
      // The cloud is high above its shadow: it slides out from the view's centre faster (parallax).
      c.cloud.setPosition(c.x + (c.x - mid.x) * 0.28 - 40, c.y + (c.y - mid.y) * 0.28 - 150);
      c.cloud.setAlpha(0.9 - dn.night * 0.55);
    }
    this.gulls.forEach((g, k) => {
      const a = t * 0.4 + g.phase;
      const gx = shipX + Math.cos(a) * 260;
      const gy = shipY - 120 + Math.sin(a) * 160;
      g.gull.setPosition(gx, gy - 140).setFrame(Math.floor(t * 5 + k) % 2 ? "gull0" : "gull1").setFlipX(Math.sin(a) > 0).setAlpha(1 - dn.night);
      g.shadow.setPosition(gx + 30, gy + 30).setAlpha(0.22 * (1 - dn.night));
    });
    this.lamps.forEach((lamp, k) => lamp.setAlpha(dn.night * (0.75 + Math.sin(t * 5 + k) * 0.08) + dn.dusk * 0.15));
    this.shade.update(dn);
  }
}

/**
 * An island's sea art raised into a block: the land is lifted above its foam and lagoon,
 * with darker rows of rock under it reading as a cliff. Built once into one texture, so
 * each island stays a single image to draw.
 */
export function raisedIslandKey(scene: Phaser.Scene, islandId: string): string {
  const key = `d25_isle_${islandId}`;
  if (scene.textures.exists(key)) return key;
  const frame = scene.textures.getFrame(SEA, `island_${islandId}`);
  if (!frame) return key;
  const w = frame.cutWidth;
  const h = frame.cutHeight;
  const read = document.createElement("canvas");
  read.width = w;
  read.height = h;
  const rctx = read.getContext("2d")!;
  rctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
  const src = rctx.getImageData(0, 0, w, h).data;
  const tex = scene.textures.createCanvas(key, w, h + CLIFF_ROWS);
  const ctx = tex?.getContext();
  if (!tex || !ctx) return key;
  const out = ctx.createImageData(w, h + CLIFF_ROWS);
  const px = out.data;
  // Land is solid and not foam; foam and the see-through lagoon are the water around it.
  const isLand = (i: number) => src[i + 3] === 255 && !(src[i] === 0xe9 && src[i + 1] === 0xfb && src[i + 2] === 0xff);
  const put = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    const o = (y * w + x) * 4;
    px[o] = r;
    px[o + 1] = g;
    px[o + 2] = b;
    px[o + 3] = a;
  };
  // Water first, at the foot of the cliff.
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (src[i + 3]! > 0 && !isLand(i)) put(x, y + CLIFF_ROWS, src[i]!, src[i + 1]!, src[i + 2]!, src[i + 3]!);
    }
  }
  // Rock rows, deepest first, then the land on top.
  for (let k = CLIFF_ROWS; k >= 0; k -= 1) {
    const shade = k === 0 ? 1 : 0.62 - (k / CLIFF_ROWS) * 0.22;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (!isLand(i)) continue;
        if (k === 0) put(x, y, src[i]!, src[i + 1]!, src[i + 2]!, 255);
        else put(x, y + k, src[i]! * shade * 0.95, src[i + 1]! * shade * 0.82, src[i + 2]! * shade * 0.7, 255);
      }
    }
  }
  ctx.putImageData(out, 0, 0);
  tex.refresh();
  return key;
}

/** Origin that puts the island's top (not its cliff) on its world position. */
export function raisedIslandOriginY(scene: Phaser.Scene, islandId: string): number {
  const frame = scene.textures.getFrame(SEA, `island_${islandId}`);
  if (!frame) return 0.5;
  return frame.cutHeight / 2 / (frame.cutHeight + CLIFF_ROWS);
}

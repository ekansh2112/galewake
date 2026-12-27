import Phaser from "phaser";
import { FOG_CELL } from "../core/constants";
import { isRevealed } from "../core/fog";

/**
 * Screen-aligned Sun-Mist veil: a pearl-gold fog bank with feathered,
 * merged holes so charted water reads as sunlit sea-mist rather than dots.
 */
export class FogVeil {
  private canvas: HTMLCanvasElement;
  private mask: HTMLCanvasElement;
  private blur: HTMLCanvasElement;
  private image: Phaser.GameObjects.Image;
  private key = "sun-mist-veil";

  constructor(private scene: Phaser.Scene) {
    this.canvas = document.createElement("canvas");
    this.mask = document.createElement("canvas");
    this.blur = document.createElement("canvas");
    this.canvas.width = 4;
    this.canvas.height = 4;
    if (scene.textures.exists(this.key)) scene.textures.remove(this.key);
    scene.textures.addCanvas(this.key, this.canvas);
    this.image = scene.add
      .image(0, 0, this.key)
      .setOrigin(0, 0)
      .setDepth(40)
      .setScrollFactor(1);
  }

  update(
    revealed: Set<string>,
    playerX: number,
    playerY: number,
    vaneRadius: number,
  ): void {
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    if (!Number.isFinite(view.width) || !Number.isFinite(view.height) || view.width < 2 || view.height < 2) {
      return;
    }
    const width = Math.max(2, Math.ceil(cam.width || view.width));
    const height = Math.max(2, Math.ceil(cam.height || view.height));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.mask.width = width;
      this.mask.height = height;
      this.blur.width = width;
      this.blur.height = height;
    }

    const ctx = this.canvas.getContext("2d");
    const mask = this.mask.getContext("2d");
    const blur = this.blur.getContext("2d");
    if (!ctx || !mask || !blur) return;

    mask.clearRect(0, 0, width, height);
    mask.globalCompositeOperation = "source-over";
    mask.fillStyle = "#000";

    const scaleX = width / view.width;
    const scaleY = height / view.height;
    if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || scaleX <= 0 || scaleY <= 0) return;
    const toScreen = (x: number, y: number) => ({
      x: (x - view.x) * scaleX,
      y: (y - view.y) * scaleY,
    });

    const startX = Math.floor(view.x / FOG_CELL) * FOG_CELL;
    const startY = Math.floor(view.y / FOG_CELL) * FOG_CELL;
    for (let y = startY; y < view.y + view.height + FOG_CELL; y += FOG_CELL) {
      for (let x = startX; x < view.x + view.width + FOG_CELL; x += FOG_CELL) {
        if (!isRevealed(revealed, x + FOG_CELL / 2, y + FOG_CELL / 2)) continue;
        const p = toScreen(x + FOG_CELL / 2, y + FOG_CELL / 2);
        this.softHole(mask, p.x, p.y, FOG_CELL * 1.45 * scaleX);
      }
    }

    const boat = toScreen(playerX, playerY);
    this.softHole(mask, boat.x, boat.y, vaneRadius * scaleX * 1.08);

    blur.clearRect(0, 0, width, height);
    blur.filter = "blur(28px)";
    blur.drawImage(this.mask, 0, 0);
    blur.filter = "blur(12px)";
    blur.globalAlpha = 0.85;
    blur.drawImage(this.mask, 0, 0);
    blur.globalAlpha = 1;
    blur.filter = "none";

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    const mist = ctx.createLinearGradient(0, 0, width, height);
    mist.addColorStop(0, "rgba(255, 250, 236, 0.9)");
    mist.addColorStop(0.45, "rgba(255, 246, 227, 0.84)");
    mist.addColorStop(1, "rgba(255, 239, 208, 0.88)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, width, height);
    this.paintWisps(ctx, width, height, this.scene.time.now);

    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(this.blur, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    const texture = this.scene.textures.get(this.key) as Phaser.Textures.CanvasTexture;
    texture.refresh();
    this.image.setTexture(this.key);
    this.image.setPosition(view.x, view.y);
    this.image.setDisplaySize(view.width, view.height);
  }

  private paintWisps(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
  ): void {
    const t = time / 2400;
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (let i = 0; i < 7; i += 1) {
      const x = ((Math.sin(t + i * 1.7) + 1) / 2) * width;
      const y = ((Math.cos(t * 0.7 + i) + 1) / 2) * height;
      const rx = 90 + (i % 3) * 40;
      const ry = 48 + (i % 2) * 22;
      const glow = ctx.createRadialGradient(x, y, 8, x, y, rx);
      glow.addColorStop(0, "rgba(255,252,244,0.55)");
      glow.addColorStop(1, "rgba(255,246,227,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private softHole(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) return;
    const r = Math.max(12, radius);
    const gradient = ctx.createRadialGradient(x, y, r * 0.18, x, y, r);
    gradient.addColorStop(0, "rgba(0,0,0,1)");
    gradient.addColorStop(0.55, "rgba(0,0,0,0.92)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawOceanWaves(
  gfx: Phaser.GameObjects.Graphics,
  view: Phaser.Geom.Rectangle,
  time: number,
): void {
  gfx.lineStyle(2.4, 0xffffff, 0.34);
  const t = time / 900;
  for (let row = 0; row < 11; row += 1) {
    const y0 = view.y + ((row + 0.5) / 11) * view.height;
    gfx.beginPath();
    for (let x = view.x; x <= view.x + view.width; x += 16) {
      const y = y0 + Math.sin(x / 70 + t + row * 0.7) * 7 + Math.sin(x / 31 - t * 1.3) * 3;
      if (x === view.x) gfx.moveTo(x, y);
      else gfx.lineTo(x, y);
    }
    gfx.strokePath();
  }
}

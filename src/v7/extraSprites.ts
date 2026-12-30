import Phaser from "phaser";

function makePx(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function r(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: string,
) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

export function registerExtraPixelSprites(scene: Phaser.Scene): void {
  makePx(scene, "px_crate", 16, 16, (ctx) => {
    r(ctx, 1, 2, 14, 13, "#3b2414");
    r(ctx, 2, 3, 12, 11, "#b07a3c");
    r(ctx, 2, 7, 12, 2, "#6a431c");
    r(ctx, 7, 3, 2, 11, "#6a431c");
    r(ctx, 3, 4, 3, 2, "#e0b56a");
  });

  makePx(scene, "px_chest", 18, 16, (ctx) => {
    r(ctx, 1, 6, 16, 9, "#3b2414");
    r(ctx, 2, 7, 14, 7, "#c48a2a");
    r(ctx, 1, 3, 16, 5, "#8a5a18");
    r(ctx, 2, 4, 14, 3, "#f0c85a");
    r(ctx, 8, 8, 3, 4, "#fff1b0");
  });

  makePx(scene, "px_cannonball", 8, 8, (ctx) => {
    r(ctx, 1, 1, 6, 6, "#1b2029");
    r(ctx, 2, 2, 4, 4, "#4f5b6e");
    r(ctx, 3, 2, 2, 2, "#d9e4f0");
  });

  makePx(scene, "px_splash", 16, 12, (ctx) => {
    r(ctx, 2, 6, 12, 4, "rgba(180,245,255,0.8)");
    r(ctx, 5, 2, 6, 6, "#e8fbff");
    r(ctx, 7, 1, 2, 3, "#ffffff");
  });

  makePx(scene, "px_lava_pool", 32, 20, (ctx) => {
    r(ctx, 2, 6, 28, 12, "#7a1d0c");
    r(ctx, 4, 7, 24, 9, "#ff4411");
    r(ctx, 8, 9, 16, 5, "#ffaa22");
    r(ctx, 12, 10, 8, 3, "#fff275");
  });

  makePx(scene, "px_coral", 20, 24, (ctx) => {
    r(ctx, 8, 10, 4, 12, "#1a6a78");
    r(ctx, 4, 6, 5, 10, "#2ec4d6");
    r(ctx, 11, 4, 5, 12, "#7ef7ff");
    r(ctx, 6, 2, 4, 8, "#9efbff");
    r(ctx, 3, 20, 14, 3, "#d8f6ff");
  });

  makePx(scene, "px_mangrove", 28, 36, (ctx) => {
    r(ctx, 12, 16, 4, 18, "#2a1c12");
    r(ctx, 6, 30, 6, 4, "#3a2818");
    r(ctx, 16, 30, 6, 4, "#3a2818");
    r(ctx, 4, 8, 20, 12, "#1d3d2c");
    r(ctx, 7, 4, 14, 10, "#2f6a48");
    r(ctx, 10, 2, 8, 6, "#4ea36a");
    r(ctx, 12, 10, 4, 4, "#52ff9a");
  });

  makePx(scene, "px_iron_wall", 24, 24, (ctx) => {
    r(ctx, 0, 0, 24, 24, "#1b2029");
    r(ctx, 2, 2, 20, 20, "#4a5568");
    r(ctx, 4, 4, 16, 16, "#637085");
    r(ctx, 11, 2, 2, 20, "#2a3140");
    r(ctx, 2, 11, 20, 2, "#2a3140");
  });

  makePx(scene, "px_heart_pickup", 14, 12, (ctx) => {
    r(ctx, 2, 2, 4, 4, "#e83b4c");
    r(ctx, 8, 2, 4, 4, "#e83b4c");
    r(ctx, 3, 5, 8, 5, "#e83b4c");
    r(ctx, 5, 9, 4, 2, "#e83b4c");
    r(ctx, 3, 3, 2, 2, "#ff9aa5");
  });
}

import Phaser from "phaser";

function makePx(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function r(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function drawCaptain(
  ctx: CanvasRenderingContext2D,
  facing: "down" | "up" | "side",
  step: number,
): void {
  const bob = step === 1 ? 1 : 0;
  r(ctx, 4, 18, 8, 2, "rgba(0,0,0,0.28)");
  if (facing === "side") {
    r(ctx, 5, 14 + bob, 3, 5, "#1b3a4a");
    r(ctx, 9, 14 + (step === 0 ? 1 : 0), 3, 5, "#163242");
    r(ctx, 5, 8 + bob, 8, 7, "#148ea0");
    r(ctx, 6, 9 + bob, 6, 5, "#1ec4d4");
    r(ctx, 11, 10 + bob, 3, 3, "#f0c14a");
    r(ctx, 6, 4 + bob, 6, 5, "#f0c8a0");
    r(ctx, 5, 3 + bob, 8, 3, "#c43b3b");
    r(ctx, 6, 2 + bob, 6, 2, "#f0c14a");
    r(ctx, 10, 6 + bob, 2, 2, "#1b2430");
    return;
  }
  const leg = step === 1 ? 1 : 0;
  r(ctx, 5, 14 + leg, 3, 5, "#1b3a4a");
  r(ctx, 9, 14 + (1 - leg), 3, 5, "#163242");
  r(ctx, 4, 8 + bob, 9, 7, "#148ea0");
  r(ctx, 5, 9 + bob, 7, 5, "#1ec4d4");
  r(ctx, 4, 11 + bob, 9, 1, "#f0c14a");
  r(ctx, 5, 4 + bob, 7, 5, "#f0c8a0");
  if (facing === "down") {
    r(ctx, 6, 6 + bob, 2, 2, "#1b2430");
    r(ctx, 10, 6 + bob, 2, 2, "#1b2430");
    r(ctx, 4, 3 + bob, 9, 3, "#c43b3b");
    r(ctx, 5, 2 + bob, 7, 2, "#f0c14a");
  } else {
    r(ctx, 4, 3 + bob, 9, 4, "#8a2a2a");
    r(ctx, 5, 2 + bob, 7, 2, "#d4a017");
    r(ctx, 6, 7 + bob, 5, 2, "#3a2418");
  }
}

export function registerIslandSprites(scene: Phaser.Scene): void {
  makePx(scene, "px_water_tile", 32, 32, (ctx) => {
    r(ctx, 0, 0, 32, 32, "#1a7fa8");
    r(ctx, 0, 0, 32, 32, "#1d89ab");
    r(ctx, 2, 6, 10, 2, "#3eb0cc");
    r(ctx, 16, 14, 12, 2, "#167394");
    r(ctx, 6, 22, 14, 2, "#4ec0d6");
    r(ctx, 20, 4, 8, 1, "#7ad4e6");
    r(ctx, 4, 28, 6, 1, "#146888");
    r(ctx, 24, 24, 5, 2, "#2a9bb8");
  });

  makePx(scene, "px_sand_tile", 32, 32, (ctx) => {
    r(ctx, 0, 0, 32, 32, "#e2c48a");
    r(ctx, 0, 0, 32, 32, "#ebcf96");
    r(ctx, 3, 5, 3, 2, "#d4b06e");
    r(ctx, 14, 9, 4, 2, "#f3ddb0");
    r(ctx, 22, 4, 3, 3, "#c9a45e");
    r(ctx, 8, 18, 5, 2, "#d8b574");
    r(ctx, 20, 22, 4, 2, "#f0d7a4");
    r(ctx, 4, 26, 2, 2, "#c49a52");
    r(ctx, 26, 14, 3, 2, "#d2ae68");
  });

  makePx(scene, "px_grass_tile", 32, 32, (ctx) => {
    r(ctx, 0, 0, 32, 32, "#5aaa45");
    r(ctx, 0, 0, 32, 32, "#62b44c");
    r(ctx, 4, 6, 2, 4, "#3f8a34");
    r(ctx, 12, 3, 2, 5, "#78c85c");
    r(ctx, 22, 10, 2, 4, "#4a963c");
    r(ctx, 8, 18, 3, 3, "#3d8232");
    r(ctx, 18, 22, 2, 4, "#74c458");
    r(ctx, 26, 26, 3, 2, "#4e9a3e");
    r(ctx, 2, 28, 2, 2, "#3a7a30");
  });

  makePx(scene, "px_cobble_tile", 32, 32, (ctx) => {
    r(ctx, 0, 0, 32, 32, "#8d8478");
    r(ctx, 1, 1, 14, 14, "#b7aea0");
    r(ctx, 17, 1, 14, 14, "#a39888");
    r(ctx, 1, 17, 14, 14, "#9c9284");
    r(ctx, 17, 17, 14, 14, "#c2b8aa");
    r(ctx, 3, 3, 6, 4, "#d2c8ba");
    r(ctx, 19, 4, 5, 3, "#c8beaf");
    r(ctx, 4, 20, 5, 3, "#b0a696");
    r(ctx, 20, 20, 6, 4, "#d8cfc2");
    r(ctx, 15, 0, 2, 32, "#6f675c");
    r(ctx, 0, 15, 32, 2, "#6f675c");
  });

  makePx(scene, "px_foam_tile", 32, 16, (ctx) => {
    r(ctx, 0, 8, 32, 6, "rgba(210,245,255,0.55)");
    r(ctx, 2, 4, 8, 4, "#e8fbff");
    r(ctx, 12, 2, 10, 5, "#f7ffff");
    r(ctx, 22, 5, 8, 4, "#d4f4ff");
    r(ctx, 6, 10, 6, 2, "#ffffff");
    r(ctx, 18, 11, 8, 2, "#ffffff");
  });

  makePx(scene, "px_pier_deck", 48, 32, (ctx) => {
    r(ctx, 0, 0, 48, 32, "#5a3418");
    for (let y = 1; y < 32; y += 6) {
      r(ctx, 0, y, 48, 4, y % 12 === 1 ? "#c4843e" : "#b06e32");
      r(ctx, 0, y, 48, 1, "#e0a85a");
      r(ctx, 0, y + 4, 48, 1, "#6a3e1c");
    }
    r(ctx, 10, 0, 2, 32, "#4a2a12");
    r(ctx, 24, 0, 2, 32, "#4a2a12");
    r(ctx, 38, 0, 2, 32, "#4a2a12");
    r(ctx, 4, 3, 2, 2, "#3a2414");
    r(ctx, 18, 15, 2, 2, "#3a2414");
    r(ctx, 32, 9, 2, 2, "#3a2414");
    r(ctx, 42, 21, 2, 2, "#3a2414");
  });

  makePx(scene, "px_dock_post", 10, 28, (ctx) => {
    r(ctx, 2, 2, 6, 24, "#3b2414");
    r(ctx, 3, 3, 4, 22, "#8a5a2c");
    r(ctx, 3, 3, 4, 3, "#c4924a");
    r(ctx, 1, 0, 8, 4, "#5a3418");
    r(ctx, 2, 1, 6, 2, "#d4a45a");
  });

  makePx(scene, "px_lantern_post", 14, 36, (ctx) => {
    r(ctx, 6, 12, 3, 22, "#3b2414");
    r(ctx, 7, 13, 1, 20, "#8a5a2c");
    r(ctx, 3, 4, 9, 10, "#1b2430");
    r(ctx, 4, 5, 7, 8, "#f0c14a");
    r(ctx, 5, 6, 5, 5, "#fff1a8");
    r(ctx, 2, 2, 11, 3, "#5a3418");
    r(ctx, 5, 0, 5, 3, "#c43b3b");
  });

  makePx(scene, "px_barrel", 16, 18, (ctx) => {
    r(ctx, 2, 3, 12, 13, "#3b2414");
    r(ctx, 3, 4, 10, 11, "#a86a32");
    r(ctx, 3, 6, 10, 2, "#6a431c");
    r(ctx, 3, 11, 10, 2, "#6a431c");
    r(ctx, 4, 4, 8, 2, "#d4a45a");
    r(ctx, 5, 8, 2, 2, "#e0b56a");
  });

  makePx(scene, "px_talk_badge", 16, 18, (ctx) => {
    r(ctx, 2, 1, 12, 12, "#1b2430");
    r(ctx, 3, 2, 10, 10, "#f0c14a");
    r(ctx, 7, 4, 3, 5, "#1b2430");
    r(ctx, 7, 10, 3, 2, "#1b2430");
    r(ctx, 6, 13, 4, 3, "#f0c14a");
  });

  makePx(scene, "px_lighthouse_harbor", 28, 52, (ctx) => {
    r(ctx, 8, 16, 12, 34, "#2a3140");
    r(ctx, 9, 17, 10, 32, "#f4ead4");
    r(ctx, 9, 22, 10, 6, "#d43535");
    r(ctx, 9, 34, 10, 6, "#d43535");
    r(ctx, 11, 40, 6, 8, "#3b2414");
    r(ctx, 6, 14, 16, 4, "#364152");
    r(ctx, 8, 6, 12, 9, "#fff280");
    r(ctx, 10, 8, 8, 5, "#fff8d0");
    r(ctx, 6, 2, 16, 5, "#d43535");
    r(ctx, 12, 0, 4, 3, "#f0c14a");
    r(ctx, 4, 48, 20, 4, "#8d8478");
  });

  makePx(scene, "px_mooring_rope", 36, 8, (ctx) => {
    r(ctx, 0, 3, 36, 2, "#d8c49a");
    r(ctx, 4, 2, 4, 4, "#c4a46a");
    r(ctx, 16, 2, 4, 4, "#c4a46a");
    r(ctx, 28, 2, 4, 4, "#c4a46a");
  });

  for (const step of [0, 1]) {
    makePx(scene, `px_captain_down_${step}`, 16, 22, (ctx) => drawCaptain(ctx, "down", step));
    makePx(scene, `px_captain_up_${step}`, 16, 22, (ctx) => drawCaptain(ctx, "up", step));
    makePx(scene, `px_captain_side_${step}`, 16, 22, (ctx) => drawCaptain(ctx, "side", step));
  }

  makePx(scene, "px_npc_dockmother", 16, 22, (ctx) => {
    r(ctx, 4, 18, 8, 2, "rgba(0,0,0,0.28)");
    r(ctx, 5, 14, 3, 5, "#3b2414");
    r(ctx, 9, 14, 3, 5, "#3b2414");
    r(ctx, 4, 8, 9, 7, "#8a3a62");
    r(ctx, 5, 9, 7, 5, "#c45a88");
    r(ctx, 5, 4, 7, 5, "#f0c8a0");
    r(ctx, 4, 2, 9, 4, "#f0e0c0");
    r(ctx, 6, 6, 2, 2, "#1b2430");
    r(ctx, 10, 6, 2, 2, "#1b2430");
  });

  for (const step of [0, 1]) {
    makePx(scene, `px_marine_${step}`, 16, 22, (ctx) => {
      const bob = step === 1 ? 1 : 0;
      r(ctx, 4, 18, 8, 2, "rgba(0,0,0,0.28)");
      r(ctx, 5, 14 + bob, 3, 5, "#1a2230");
      r(ctx, 9, 14 + (step === 0 ? 1 : 0), 3, 5, "#141c28");
      r(ctx, 4, 8 + bob, 9, 7, "#1c3358");
      r(ctx, 5, 9 + bob, 7, 5, "#2a4a78");
      r(ctx, 4, 11 + bob, 9, 2, "#c43b3b");
      r(ctx, 12, 9 + bob, 3, 8, "#8a9098");
      r(ctx, 13, 8 + bob, 2, 3, "#d8dde4");
      r(ctx, 5, 4 + bob, 7, 5, "#e0b888");
      r(ctx, 4, 2 + bob, 9, 3, "#1b2430");
      r(ctx, 5, 1 + bob, 7, 2, "#c43b3b");
      r(ctx, 6, 6 + bob, 2, 2, "#1b2430");
      r(ctx, 10, 6 + bob, 2, 2, "#1b2430");
    });
  }

  makePx(scene, "px_alert_mark", 10, 14, (ctx) => {
    r(ctx, 3, 0, 4, 9, "#f0c14a");
    r(ctx, 4, 1, 2, 7, "#fff1a8");
    r(ctx, 3, 11, 4, 3, "#f0c14a");
  });

  makePx(scene, "px_slash_arc", 32, 26, (ctx) => {
    r(ctx, 2, 2, 22, 4, "#ffffff");
    r(ctx, 6, 5, 22, 4, "#fff4a8");
    r(ctx, 10, 9, 20, 4, "#ffe08a");
    r(ctx, 14, 13, 16, 4, "#f0c14a");
    r(ctx, 18, 17, 12, 4, "#fff6c8");
    r(ctx, 20, 21, 8, 3, "#ffe08a");
    r(ctx, 0, 3, 6, 3, "#ffffff");
    r(ctx, 24, 8, 6, 3, "#ffffff");
  });

  makePx(scene, "px_gold_drop", 12, 12, (ctx) => {
    r(ctx, 2, 2, 8, 8, "#8a5a12");
    r(ctx, 3, 3, 6, 6, "#f0c14a");
    r(ctx, 4, 4, 3, 2, "#fff1a8");
  });

  makePx(scene, "px_npc_fisher", 16, 22, (ctx) => {
    r(ctx, 4, 18, 8, 2, "rgba(0,0,0,0.28)");
    r(ctx, 5, 14, 3, 5, "#1b3a4a");
    r(ctx, 9, 14, 3, 5, "#1b3a4a");
    r(ctx, 4, 8, 9, 7, "#2f6a48");
    r(ctx, 5, 9, 7, 5, "#3f8a58");
    r(ctx, 5, 4, 7, 5, "#e0b888");
    r(ctx, 3, 3, 11, 3, "#d8c49a");
    r(ctx, 6, 6, 2, 2, "#1b2430");
    r(ctx, 10, 6, 2, 2, "#1b2430");
  });
}

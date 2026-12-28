import Phaser from "phaser";
import { registerPixelSprites } from "../proceduralSprites";

function makePx(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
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

function r(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

export function registerV7PixelAssets(scene: Phaser.Scene) {
  registerPixelSprites(scene);

  // =========================================================================
  // 6 CUSTOM 16-BIT PIXEL-ART BOSS SPRITES
  // =========================================================================

  // Boss 1: Harbor Reeve (44x48) — Armored Armada Garrison Commander w/ Halberd
  makePx(scene, "boss_harbor_reeve", 44, 48, (ctx) => {
    r(ctx, 10, 41, 24, 5, "rgba(0,0,0,0.38)");
    // Crimson cape
    r(ctx, 9, 15, 26, 26, "#1a1014");
    r(ctx, 10, 16, 24, 24, "#b82532");
    r(ctx, 12, 18, 20, 18, "#d93644");
    // Armored boots & legs
    r(ctx, 14, 34, 6, 9, "#1b2029");
    r(ctx, 24, 34, 6, 9, "#1b2029");
    r(ctx, 15, 35, 4, 7, "#637085");
    r(ctx, 25, 35, 4, 7, "#637085");
    // Broad steel torso & pauldrons
    r(ctx, 11, 16, 22, 19, "#1b2029");
    r(ctx, 12, 17, 20, 17, "#7c8aa1");
    r(ctx, 14, 19, 16, 12, "#95a5bd");
    r(ctx, 13, 29, 18, 3, "#e8b94d"); // gold belt
    // Shoulder pauldrons w/ gold trim
    r(ctx, 7, 15, 8, 9, "#1b2029");
    r(ctx, 8, 16, 6, 7, "#68768c");
    r(ctx, 8, 16, 6, 2, "#f0c85a");
    r(ctx, 29, 15, 8, 9, "#1b2029");
    r(ctx, 30, 16, 6, 7, "#68768c");
    r(ctx, 30, 16, 6, 2, "#f0c85a");
    // Helmet + Crimson plume
    r(ctx, 17, 2, 10, 6, "#1f1215");
    r(ctx, 18, 3, 8, 4, "#e83b4c");
    r(ctx, 15, 7, 14, 11, "#1b2029");
    r(ctx, 16, 8, 12, 9, "#91a0b8");
    r(ctx, 18, 12, 8, 2, "#141821"); // visor
    r(ctx, 19, 12, 2, 2, "#ff6b6b");
    r(ctx, 23, 12, 2, 2, "#ff6b6b");
    // Massive Sweeping Halberd (right side)
    r(ctx, 36, 4, 3, 40, "#4a2c17");
    r(ctx, 37, 4, 1, 40, "#8f5c34");
    r(ctx, 32, 3, 11, 11, "#1b2029");
    r(ctx, 33, 4, 9, 9, "#cfdbe8");
    r(ctx, 33, 4, 9, 2, "#ffffff");
    r(ctx, 39, 5, 3, 7, "#f0c85a");
  });

  // Boss 2: Kiln Colossus (60x60) — Molten-Core Volcanic Basalt Golem
  makePx(scene, "boss_kiln_colossus", 60, 60, (ctx) => {
    r(ctx, 10, 50, 40, 8, "rgba(0,0,0,0.45)");
    // Massive stone legs
    r(ctx, 14, 38, 12, 16, "#1c1821");
    r(ctx, 34, 38, 12, 16, "#1c1821");
    r(ctx, 16, 40, 8, 12, "#4a4354");
    r(ctx, 36, 40, 8, 12, "#4a4354");
    // Hulking basalt torso
    r(ctx, 10, 12, 40, 30, "#1c1821");
    r(ctx, 12, 14, 36, 26, "#453e4f");
    r(ctx, 14, 16, 28, 20, "#5a5266");
    // Huge magma shoulder crags
    r(ctx, 4, 10, 14, 16, "#1c1821");
    r(ctx, 6, 12, 10, 12, "#544c61");
    r(ctx, 42, 10, 14, 16, "#1c1821");
    r(ctx, 44, 12, 10, 12, "#544c61");
    // Crushing stone fists
    r(ctx, 2, 26, 13, 18, "#1c1821");
    r(ctx, 4, 28, 9, 14, "#4f475c");
    r(ctx, 6, 34, 5, 4, "#ff7722"); // glowing knuckles
    r(ctx, 45, 26, 13, 18, "#1c1821");
    r(ctx, 47, 28, 9, 14, "#4f475c");
    r(ctx, 49, 34, 5, 4, "#ff7722");
    // Glowing molten furnace core in chest!
    r(ctx, 21, 20, 18, 14, "#ff4411");
    r(ctx, 23, 22, 14, 10, "#ff9922");
    r(ctx, 26, 24, 8, 6, "#fff275");
    // Iron furnace grate bars over core
    r(ctx, 25, 20, 2, 14, "#241f2b");
    r(ctx, 33, 20, 2, 14, "#241f2b");
    // Lava cracks across shoulders
    r(ctx, 10, 16, 4, 6, "#ff6622");
    r(ctx, 46, 16, 4, 6, "#ff6622");
    // Horned basalt head + glowing eyes
    r(ctx, 20, 4, 20, 12, "#1c1821");
    r(ctx, 22, 6, 16, 8, "#595066");
    r(ctx, 24, 9, 4, 3, "#ffee66");
    r(ctx, 32, 9, 4, 3, "#ffee66");
  });

  // Boss 3: The Bellwarden (52x56) — Ornate Bronze Sentinel w/ Giant Bell-Hammer
  makePx(scene, "boss_bellwarden", 52, 56, (ctx) => {
    r(ctx, 12, 47, 28, 6, "rgba(0,0,0,0.4)");
    // Robe & bronze greaves
    r(ctx, 14, 34, 24, 16, "#241910");
    r(ctx, 16, 36, 20, 12, "#325c6e");
    r(ctx, 18, 42, 16, 4, "#e6b84c");
    // Bell-shaped ornate bronze torso & mantle
    r(ctx, 11, 14, 30, 23, "#241910");
    r(ctx, 13, 16, 26, 19, "#b88235");
    r(ctx, 15, 18, 22, 14, "#dba44b");
    r(ctx, 19, 20, 14, 10, "#f5d47a");
    // Bell-dome helmet
    r(ctx, 17, 4, 18, 13, "#241910");
    r(ctx, 19, 6, 14, 9, "#d9a248");
    r(ctx, 21, 7, 10, 4, "#fae08c");
    r(ctx, 21, 11, 10, 3, "#1a1410");
    r(ctx, 23, 11, 2, 2, "#6ef7ff");
    r(ctx, 27, 11, 2, 2, "#6ef7ff");
    // Giant Resonant Brass Bell-Hammer!
    r(ctx, 4, 16, 3, 30, "#4a2c17");
    r(ctx, 1, 6, 14, 15, "#241910");
    r(ctx, 3, 8, 10, 11, "#d99e3b");
    r(ctx, 4, 9, 8, 5, "#fae08c");
    r(ctx, 2, 18, 12, 3, "#8a5a1b");
    r(ctx, 6, 21, 4, 3, "#fff4b0"); // clapper
  });

  // Boss 4: Glass Tide Maw (64x52) — Crystalline Turquoise Sea-Serpent Leviathan
  makePx(scene, "boss_glass_tide_maw", 64, 52, (ctx) => {
    // Swirling water base
    r(ctx, 6, 38, 52, 10, "rgba(180,250,255,0.75)");
    r(ctx, 12, 42, 40, 8, "rgba(38,215,235,0.65)");
    // Coiled serpent neck & body
    r(ctx, 16, 14, 32, 28, "#0e3142");
    r(ctx, 18, 16, 28, 24, "#1e88a8");
    r(ctx, 22, 18, 20, 20, "#38c6db");
    // Crystalline coral crown spikes!
    r(ctx, 10, 6, 8, 12, "#0e3142");
    r(ctx, 12, 8, 4, 8, "#7ef7ff");
    r(ctx, 26, 1, 12, 14, "#0e3142");
    r(ctx, 28, 3, 8, 10, "#9efbff");
    r(ctx, 46, 6, 8, 12, "#0e3142");
    r(ctx, 48, 8, 4, 8, "#7ef7ff");
    // Fierce crystal jaws & fangs
    r(ctx, 14, 18, 36, 18, "#0e3142");
    r(ctx, 16, 20, 32, 14, "#24a8c4");
    r(ctx, 20, 25, 24, 9, "#0b1e2e"); // open maw
    // Glowing fangs
    r(ctx, 22, 25, 3, 4, "#ffffff");
    r(ctx, 30, 25, 4, 5, "#ffffff");
    r(ctx, 39, 25, 3, 4, "#ffffff");
    // Glowing golden-cyan eyes
    r(ctx, 20, 20, 5, 4, "#ffee66");
    r(ctx, 39, 20, 5, 4, "#ffee66");
    // Side crystal fins
    r(ctx, 4, 22, 12, 12, "#155770");
    r(ctx, 6, 24, 8, 8, "#63ebff");
    r(ctx, 48, 22, 12, 12, "#155770");
    r(ctx, 50, 24, 8, 8, "#63ebff");
  });

  // Boss 5: The Mire Cantor (48x56) — Hooded Swamp Necromancer w/ Spirit Lantern Staff
  makePx(scene, "boss_mire_cantor", 48, 56, (ctx) => {
    r(ctx, 10, 46, 28, 7, "rgba(20,220,140,0.35)");
    // Tattered dark emerald/indigo floating robe
    r(ctx, 12, 14, 24, 34, "#121624");
    r(ctx, 14, 16, 20, 30, "#243b42");
    r(ctx, 16, 18, 16, 24, "#2f5756");
    r(ctx, 18, 22, 12, 18, "#1b2838");
    // Glowing emerald rune stole
    r(ctx, 21, 20, 6, 22, "#42f59b");
    r(ctx, 23, 22, 2, 18, "#c2ffe0");
    // Tall pointed hood & glowing eyes
    r(ctx, 16, 2, 16, 16, "#121624");
    r(ctx, 18, 4, 12, 12, "#2f5756");
    r(ctx, 19, 9, 10, 6, "#090d14");
    r(ctx, 21, 11, 2, 2, "#59ffaa");
    r(ctx, 25, 11, 2, 2, "#59ffaa");
    // Spirit Lantern Staff (left)
    r(ctx, 6, 10, 3, 38, "#3a281d");
    r(ctx, 2, 6, 11, 13, "#121624");
    r(ctx, 4, 8, 7, 9, "#42f59b");
    r(ctx, 6, 10, 3, 5, "#ffffff");
    // Floating spectral mist orb (right)
    r(ctx, 37, 20, 9, 9, "#7d54ff");
    r(ctx, 39, 22, 5, 5, "#d8c4ff");
  });

  // Boss 6: Admiral Veyra (48x54) — Crimson-Coat Armada Final Boss w/ Dual Sabers
  makePx(scene, "boss_admiral_veyra", 48, 54, (ctx) => {
    r(ctx, 12, 46, 24, 6, "rgba(0,0,0,0.42)");
    // Flowing Crimson & Gold Admiral Longcoat
    r(ctx, 11, 18, 26, 28, "#1c0e14");
    r(ctx, 13, 20, 22, 24, "#a81d2b");
    r(ctx, 15, 22, 18, 20, "#d42c3b");
    // White & gold naval waistcoat
    r(ctx, 19, 21, 10, 18, "#f5ecd8");
    r(ctx, 23, 22, 2, 16, "#f0c85a");
    r(ctx, 14, 32, 20, 3, "#1b2029");
    r(ctx, 22, 32, 4, 3, "#f0c85a");
    // Gold epaulettes
    r(ctx, 10, 18, 6, 5, "#f0c85a");
    r(ctx, 32, 18, 6, 5, "#f0c85a");
    // Head + Grand Admiral Tricorn Hat + White/Crimson Plume
    r(ctx, 18, 11, 12, 10, "#1c0e14");
    r(ctx, 19, 12, 10, 8, "#f2c399");
    r(ctx, 21, 15, 2, 2, "#1c0e14");
    r(ctx, 26, 15, 2, 2, "#1c0e14");
    // Tricorn hat
    r(ctx, 11, 5, 26, 8, "#141821");
    r(ctx, 14, 3, 20, 6, "#232a38");
    r(ctx, 13, 9, 22, 2, "#f0c85a"); // gold brim
    r(ctx, 31, 1, 7, 6, "#ff4d5a"); // plume
    // Dual Glowing Crimson-Gold Sabers!
    r(ctx, 3, 14, 4, 18, "#ff5566");
    r(ctx, 4, 14, 2, 16, "#ffffff");
    r(ctx, 2, 30, 8, 3, "#f0c85a");
    r(ctx, 41, 14, 4, 18, "#ff5566");
    r(ctx, 42, 14, 2, 16, "#ffffff");
    r(ctx, 38, 30, 8, 3, "#f0c85a");
  });

  // =========================================================================
  // ECHO ART PIXEL VFX & 20x20 SIGIL ICONS
  // =========================================================================
  makePx(scene, "vfx_cinder_ring_px", 72, 72, (ctx) => {
    ctx.strokeStyle = "rgba(255, 110, 20, 0.55)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(36, 36, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ffaa22";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(36, 36, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#fff5a8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(36, 36, 28, 0, Math.PI * 2);
    ctx.stroke();
  });

  makePx(scene, "vfx_tidebreaker_px", 68, 32, (ctx) => {
    r(ctx, 2, 10, 56, 12, "rgba(38,215,245,0.45)");
    r(ctx, 8, 12, 52, 8, "#2ce6ff");
    r(ctx, 18, 14, 44, 4, "#ffffff");
    r(ctx, 56, 6, 8, 20, "#7ef8ff");
    r(ctx, 62, 10, 6, 12, "#ffffff");
  });

  makePx(scene, "vfx_ash_shadow_px", 48, 32, (ctx) => {
    r(ctx, 2, 10, 38, 12, "rgba(130,80,255,0.45)");
    r(ctx, 8, 13, 34, 6, "#9e6bff");
    r(ctx, 16, 15, 28, 2, "#f0e6ff");
  });

  // 4 Sigil Icons (20x20)
  makePx(scene, "sigil_tempest", 20, 20, (ctx) => {
    r(ctx, 1, 1, 18, 18, "#0f2a3d");
    r(ctx, 3, 12, 14, 4, "#36e6f5");
    r(ctx, 6, 7, 10, 5, "#8ff8ff");
    r(ctx, 10, 3, 5, 6, "#ffffff");
  });
  makePx(scene, "sigil_cinder", 20, 20, (ctx) => {
    r(ctx, 1, 1, 18, 18, "#38170c");
    r(ctx, 5, 7, 10, 10, "#ff5522");
    r(ctx, 7, 4, 6, 10, "#ffaa22");
    r(ctx, 8, 9, 4, 6, "#fff499");
  });
  makePx(scene, "sigil_tide", 20, 20, (ctx) => {
    r(ctx, 1, 1, 18, 18, "#0e2b38");
    r(ctx, 3, 11, 14, 5, "#22b8e0");
    r(ctx, 5, 6, 10, 5, "#6ef0ff");
    r(ctx, 11, 4, 4, 4, "#ffffff");
  });
  makePx(scene, "sigil_ash", 20, 20, (ctx) => {
    r(ctx, 1, 1, 18, 18, "#1f1433");
    r(ctx, 5, 5, 10, 10, "#7c4dff");
    r(ctx, 7, 7, 6, 6, "#c9b3ff");
    r(ctx, 9, 9, 2, 2, "#ffffff");
  });

  // =========================================================================
  // BIOME PROPS & NPC PORTRAITS
  // =========================================================================
  makePx(scene, "px_portrait_barkeep", 28, 28, (ctx) => {
    r(ctx, 0, 0, 28, 28, "#253347");
    r(ctx, 5, 18, 18, 10, "#6b3e26"); // apron & shoulders
    r(ctx, 8, 19, 12, 9, "#e8dcc4");
    r(ctx, 7, 5, 14, 14, "#1c1816");
    r(ctx, 8, 6, 12, 12, "#f0bf92"); // head
    r(ctx, 8, 13, 12, 6, "#8c5630"); // warm beard
    r(ctx, 11, 15, 6, 2, "#f0bf92");
    r(ctx, 10, 10, 2, 2, "#1c1816");
    r(ctx, 16, 10, 2, 2, "#1c1816");
    r(ctx, 7, 4, 14, 3, "#54321a"); // bandana/hair
  });

  makePx(scene, "px_market_stall", 36, 28, (ctx) => {
    r(ctx, 2, 15, 32, 11, "#2a1810");
    r(ctx, 3, 16, 30, 9, "#9c6639");
    r(ctx, 1, 2, 34, 14, "#2a1810");
    for (let i = 0; i < 6; i++) {
      r(ctx, 2 + i * 5.3, 3, 5.4, 12, i % 2 === 0 ? "#d13b3b" : "#f7ebd2");
    }
    r(ctx, 2, 12, 32, 3, "rgba(0,0,0,0.2)");
  });

  makePx(scene, "px_shrine_pedestal", 40, 40, (ctx) => {
    r(ctx, 4, 20, 32, 18, "#1b2838");
    r(ctx, 6, 22, 28, 14, "#5f748a");
    r(ctx, 9, 24, 22, 10, "#7c94ad");
    r(ctx, 14, 6, 12, 20, "#0e3a4a");
    r(ctx, 16, 8, 8, 16, "#36e6f5");
    r(ctx, 18, 10, 4, 10, "#ffffff");
  });

  makePx(scene, "px_swamp_lantern", 16, 28, (ctx) => {
    r(ctx, 6, 8, 4, 19, "#362417");
    r(ctx, 4, 2, 8, 9, "#15211c");
    r(ctx, 5, 3, 6, 7, "#52ff9a");
    r(ctx, 7, 5, 2, 3, "#ffffff");
  });

  makePx(scene, "px_armada_banner", 16, 32, (ctx) => {
    r(ctx, 2, 1, 12, 3, "#e8b94d");
    r(ctx, 3, 4, 10, 22, "#1c1215");
    r(ctx, 4, 5, 8, 19, "#c82834");
    r(ctx, 6, 9, 4, 8, "#f0c85a");
    r(ctx, 4, 24, 3, 4, "#c82834");
    r(ctx, 9, 24, 3, 4, "#c82834");
  });

  makePx(scene, "px_cannon_fort", 24, 20, (ctx) => {
    r(ctx, 2, 10, 20, 8, "#3b2414");
    r(ctx, 4, 11, 16, 6, "#8a562e");
    r(ctx, 6, 3, 14, 10, "#171c24");
    r(ctx, 7, 4, 12, 8, "#4f5b6e");
    r(ctx, 18, 4, 4, 8, "#171c24");
  });

  makePx(scene, "px_lighthouse_small", 24, 40, (ctx) => {
    r(ctx, 7, 12, 10, 26, "#1f2430");
    r(ctx, 8, 13, 8, 24, "#f5edd8");
    r(ctx, 8, 17, 8, 5, "#d43535");
    r(ctx, 8, 27, 8, 5, "#d43535");
    r(ctx, 6, 10, 12, 3, "#364152");
    r(ctx, 8, 4, 8, 6, "#fff280");
    r(ctx, 6, 1, 12, 4, "#d43535");
  });

  makePx(scene, "px_banner_claimed", 20, 36, (ctx) => {
    r(ctx, 3, 2, 3, 33, "#e8c468");
    r(ctx, 6, 4, 13, 14, "#143040");
    r(ctx, 7, 5, 11, 12, "#24b8cc");
    r(ctx, 10, 8, 5, 6, "#fae08c");
  });
}

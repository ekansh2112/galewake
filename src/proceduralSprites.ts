import Phaser from "phaser";

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  pixelated = false
) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  if (pixelated) {
    ctx.imageSmoothingEnabled = false;
  }
  draw(ctx, w, h);
  tex.refresh();
  if (pixelated) {
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

export function registerPixelSprites(scene: Phaser.Scene) {
  // 1. Pixel-art Player Wooden Sloop (40x48)
  makeCanvas(scene, "px_player_sloop", 40, 48, (ctx) => {
    px(ctx, 11, 8, 18, 36, "rgba(8,35,58,0.35)");
    px(ctx, 18, 4, 4, 4, "#2a1810");
    px(ctx, 15, 8, 10, 4, "#2a1810");
    px(ctx, 12, 12, 16, 24, "#2a1810");
    px(ctx, 13, 36, 14, 5, "#2a1810");
    px(ctx, 15, 41, 10, 3, "#2a1810");
    px(ctx, 19, 0, 2, 7, "#6b4226");
    px(ctx, 19, 0, 2, 2, "#d8b46e");
    px(ctx, 16, 9, 8, 3, "#7c4a26");
    px(ctx, 13, 12, 14, 24, "#8b542c");
    px(ctx, 14, 36, 12, 4, "#7c4a26");
    px(ctx, 16, 40, 8, 2, "#653b1e");
    px(ctx, 15, 13, 10, 22, "#c68b52");
    px(ctx, 15, 17, 10, 1, "#a66d3b");
    px(ctx, 15, 22, 10, 1, "#a66d3b");
    px(ctx, 15, 27, 10, 1, "#a66d3b");
    px(ctx, 15, 32, 10, 1, "#a66d3b");
    px(ctx, 15, 37, 10, 2, "#e8b94d");
    px(ctx, 10, 19, 3, 2, "#2c313a");
    px(ctx, 10, 26, 3, 2, "#2c313a");
    px(ctx, 27, 19, 3, 2, "#2c313a");
    px(ctx, 27, 26, 3, 2, "#2c313a");
    px(ctx, 6, 15, 28, 3, "#3b281c");
    px(ctx, 7, 16, 26, 11, "#2a1810");
    px(ctx, 8, 17, 24, 9, "#f5edd8");
    px(ctx, 8, 17, 24, 2, "#fffdf5");
    px(ctx, 8, 23, 24, 3, "#d8cbb0");
    px(ctx, 17, 18, 6, 6, "#26a6b8");
    px(ctx, 19, 19, 2, 4, "#8ff4ff");
    px(ctx, 18, 14, 4, 4, "#54321a");
    px(ctx, 19, 15, 2, 2, "#f0c85a");
    px(ctx, 21, 15, 5, 2, "#26d0ce");
  }, true);

  // 2. Pixel-art Iron Armada Patrol Warship (46x54)
  makeCanvas(scene, "px_armada_ironclad", 46, 54, (ctx) => {
    px(ctx, 12, 8, 22, 40, "rgba(8,24,42,0.4)");
    px(ctx, 21, 1, 4, 7, "#1b2029");
    px(ctx, 22, 2, 2, 5, "#8b98aa");
    px(ctx, 17, 7, 12, 5, "#171c24");
    px(ctx, 13, 12, 20, 29, "#171c24");
    px(ctx, 15, 41, 16, 6, "#171c24");
    px(ctx, 18, 8, 10, 4, "#525d6e");
    px(ctx, 14, 12, 18, 28, "#606c7f");
    px(ctx, 16, 40, 14, 5, "#465060");
    px(ctx, 17, 14, 12, 24, "#3b4452");
    px(ctx, 18, 18, 10, 1, "#262c36");
    px(ctx, 18, 24, 10, 1, "#262c36");
    px(ctx, 18, 30, 10, 1, "#262c36");
    px(ctx, 10, 17, 4, 3, "#1a1f28");
    px(ctx, 10, 25, 4, 3, "#1a1f28");
    px(ctx, 10, 33, 4, 3, "#1a1f28");
    px(ctx, 32, 17, 4, 3, "#1a1f28");
    px(ctx, 32, 25, 4, 3, "#1a1f28");
    px(ctx, 32, 33, 4, 3, "#1a1f28");
    px(ctx, 6, 17, 34, 3, "#1b2029");
    px(ctx, 7, 18, 32, 12, "#1f1215");
    px(ctx, 8, 19, 30, 10, "#c82d38");
    px(ctx, 8, 19, 30, 2, "#e84a54");
    px(ctx, 8, 26, 30, 3, "#941d27");
    px(ctx, 20, 20, 6, 7, "#20242c");
    px(ctx, 21, 21, 4, 5, "#e6c35c");
    px(ctx, 12, 35, 22, 6, "#1f1215");
    px(ctx, 13, 36, 20, 4, "#b82833");
    px(ctx, 21, 16, 4, 4, "#262c36");
    px(ctx, 25, 16, 6, 2, "#ff4d5a");
  }, true);

  // 3. Pixel-art Volcanic Island (112x88)
  makeCanvas(scene, "px_volcano_island", 112, 88, (ctx) => {
    ctx.fillStyle = "rgba(96,225,220,0.45)";
    ctx.beginPath();
    ctx.ellipse(56, 56, 54, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, 12, 44, 88, 28, "#dff9ff");
    px(ctx, 18, 38, 76, 38, "#dff9ff");
    px(ctx, 15, 45, 82, 24, "#e8c982");
    px(ctx, 21, 40, 70, 33, "#f0d797");
    px(ctx, 26, 66, 60, 7, "#d6b065");
    px(ctx, 22, 40, 68, 22, "#3f8c4d");
    px(ctx, 28, 36, 56, 22, "#56a856");
    px(ctx, 24, 52, 16, 8, "#2e6d3d");
    px(ctx, 72, 50, 16, 9, "#2e6d3d");
    px(ctx, 26, 36, 60, 22, "#24222b");
    px(ctx, 31, 26, 50, 24, "#24222b");
    px(ctx, 37, 16, 38, 20, "#24222b");
    px(ctx, 43, 8, 26, 14, "#24222b");
    px(ctx, 28, 37, 56, 19, "#484454");
    px(ctx, 33, 27, 46, 20, "#555063");
    px(ctx, 39, 17, 34, 16, "#625d73");
    px(ctx, 45, 10, 22, 10, "#4c4859");
    px(ctx, 60, 14, 16, 38, "#34313f");
    px(ctx, 68, 28, 16, 26, "#2c2936");
    px(ctx, 47, 10, 18, 6, "#ff5522");
    px(ctx, 49, 11, 14, 4, "#ffaa22");
    px(ctx, 52, 12, 8, 2, "#fff275");
    px(ctx, 54, 16, 3, 8, "#ff6622");
    px(ctx, 52, 24, 3, 9, "#ff7722");
    px(ctx, 50, 33, 4, 7, "#ffaa22");
    px(ctx, 48, 40, 3, 6, "#ff5522");
    px(ctx, 61, 17, 2, 7, "#ff5522");
    px(ctx, 63, 24, 3, 8, "#ff8822");
    px(ctx, 65, 32, 2, 7, "#ff5522");
    px(ctx, 52, 68, 8, 10, "#4a2c17");
    px(ctx, 53, 69, 6, 8, "#a66c3b");
    px(ctx, 53, 71, 6, 1, "#6b4226");
    px(ctx, 53, 74, 6, 1, "#6b4226");
  }, true);

  // 4. Pixel-art Tropical Palm Tree (24x30)
  makeCanvas(scene, "px_palm_tree", 24, 30, (ctx) => {
    px(ctx, 6, 25, 12, 4, "rgba(0,0,0,0.28)");
    px(ctx, 10, 12, 4, 15, "#3b2314");
    px(ctx, 11, 13, 2, 13, "#9c6839");
    px(ctx, 11, 16, 2, 1, "#6e4624");
    px(ctx, 11, 20, 2, 1, "#6e4624");
    px(ctx, 11, 24, 2, 1, "#6e4624");
    px(ctx, 9, 11, 2, 2, "#5c361a");
    px(ctx, 13, 11, 2, 2, "#5c361a");
    const fronds = [
      [2, 7, 9, 4], [13, 7, 9, 4],
      [4, 3, 7, 5], [13, 3, 7, 5],
      [8, 1, 8, 5], [3, 11, 6, 4], [15, 11, 6, 4],
    ];
    for (const frond of fronds) {
      px(ctx, frond[0] ?? 0, frond[1] ?? 0, frond[2] ?? 0, frond[3] ?? 0, "#1c4d2a");
    }
    px(ctx, 3, 8, 8, 2, "#4ec45a");
    px(ctx, 13, 8, 8, 2, "#4ec45a");
    px(ctx, 5, 4, 6, 3, "#62db68");
    px(ctx, 13, 4, 6, 3, "#62db68");
    px(ctx, 9, 2, 6, 3, "#7be874");
    px(ctx, 4, 12, 4, 2, "#359e45");
    px(ctx, 16, 12, 4, 2, "#359e45");
  }, true);

  // 5. Pixel-art Cloud Puff for Fog of War (36x24)
  makeCanvas(scene, "px_cloud_puff", 36, 24, (ctx) => {
    px(ctx, 4, 8, 28, 12, "#8aa4be");
    px(ctx, 8, 4, 20, 14, "#b6cbe0");
    px(ctx, 2, 11, 32, 9, "#a5bdd4");
    px(ctx, 6, 6, 24, 10, "#dce8f5");
    px(ctx, 10, 4, 14, 6, "#f2f8ff");
    px(ctx, 5, 16, 26, 4, "#7d97b3");
  }, true);

  // 6. Pixel-art Tempest Blade Slash Arc (44x36)
  makeCanvas(scene, "px_tempest_arc", 44, 36, (ctx) => {
    ctx.strokeStyle = "rgba(38, 232, 255, 0.45)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(12, 18, 22, -1.1, 1.1);
    ctx.stroke();
    ctx.strokeStyle = "#3ef2ff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(12, 18, 22, -1.05, 1.05);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(14, 18, 21, -0.9, 0.9);
    ctx.stroke();
  }, true);

  // 7. Pixel-art Rumor Bottle Speech Bubble (26x22)
  makeCanvas(scene, "px_bottle_bubble", 26, 22, (ctx) => {
    px(ctx, 2, 1, 22, 15, "#1f2430");
    px(ctx, 3, 2, 20, 13, "#fff8e7");
    px(ctx, 10, 16, 6, 3, "#1f2430");
    px(ctx, 11, 15, 4, 3, "#fff8e7");
    px(ctx, 7, 5, 4, 8, "#2a7c6f");
    px(ctx, 8, 4, 2, 2, "#b58046");
    px(ctx, 8, 7, 2, 4, "#f0d48a");
    px(ctx, 15, 4, 3, 6, "#d98218");
    px(ctx, 15, 11, 3, 2, "#d98218");
  }, true);

  // 8. Pixel-art Foam Crest (14x6)
  makeCanvas(scene, "px_wave_crest", 14, 6, (ctx) => {
    px(ctx, 2, 2, 10, 2, "rgba(220,250,255,0.75)");
    px(ctx, 4, 1, 6, 1, "rgba(255,255,255,0.9)");
  }, true);

  // 8b. Pixel-art Floating Rumor Bottle in Water (18x18)
  makeCanvas(scene, "px_rumor_bottle", 18, 18, (ctx) => {
    px(ctx, 2, 11, 14, 4, "rgba(210,250,255,0.75)");
    px(ctx, 6, 4, 6, 9, "#1c2430");
    px(ctx, 7, 5, 4, 7, "#289c8a");
    px(ctx, 8, 2, 2, 3, "#c48a47");
    px(ctx, 8, 7, 2, 4, "#fae090");
    px(ctx, 7, 5, 1, 3, "#8ff5e8");
  }, true);

  // 9. Soft Particle Dot (12x12)
  makeCanvas(scene, "soft_particle", 12, 12, (ctx) => {
    px(ctx, 3, 3, 6, 6, "rgba(255,255,255,0.9)");
    px(ctx, 4, 2, 4, 8, "rgba(255,255,255,0.65)");
    px(ctx, 2, 4, 8, 4, "rgba(255,255,255,0.65)");
  }, true);
}

export function registerIllustratedSprites(scene: Phaser.Scene) {
  // 1. Soft Painterly Cloud Puff (128x88)
  makeCanvas(scene, "hd_cloud_puff", 128, 88, (ctx) => {
    const drawLobe = (x: number, y: number, r: number, c1: string, c2: string) => {
      const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawLobe(34, 54, 28, "#dbe8f5", "#9db4cc");
    drawLobe(92, 54, 28, "#dbe8f5", "#9db4cc");
    drawLobe(64, 42, 36, "#f4f9ff", "#b8cde0");
    drawLobe(46, 36, 26, "#ffffff", "#cddff0");
    drawLobe(82, 38, 24, "#f7fbff", "#c5d8eb");
  });

  // 2. HD Lighthouse Spire Island (240x240)
  makeCanvas(scene, "hd_lighthouse_island", 240, 240, (ctx) => {
    const reef = ctx.createRadialGradient(120, 140, 30, 120, 140, 114);
    reef.addColorStop(0, "rgba(80,235,220,0.65)");
    reef.addColorStop(0.75, "rgba(65,210,210,0.35)");
    reef.addColorStop(1, "rgba(65,210,210,0)");
    ctx.fillStyle = reef;
    ctx.beginPath();
    ctx.ellipse(120, 142, 114, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(235,252,255,0.8)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(120, 142, 92, 54, -0.05, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#ecd396";
    ctx.strokeStyle = "#b89658";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(120, 142, 84, 48, -0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#4caf58";
    ctx.strokeStyle = "#2d7038";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(118, 132, 62, 34, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#6c7585";
    ctx.strokeStyle = "#373e4a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(82, 136);
    ctx.quadraticCurveTo(96, 98, 120, 96);
    ctx.quadraticCurveTo(148, 98, 158, 136);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f5efe0";
    ctx.strokeStyle = "#2d333d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(106, 122);
    ctx.lineTo(111, 46);
    ctx.lineTo(129, 46);
    ctx.lineTo(134, 122);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#cf3a3a";
    ctx.fillRect(110, 62, 20, 14);
    ctx.fillRect(108, 92, 24, 14);
    ctx.strokeStyle = "#2d333d";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(106, 122);
    ctx.lineTo(111, 46);
    ctx.lineTo(129, 46);
    ctx.lineTo(134, 122);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = "#3b4252";
    ctx.fillRect(104, 42, 32, 6);
    ctx.strokeRect(104, 42, 32, 6);
    const glow = ctx.createRadialGradient(120, 34, 3, 120, 34, 44);
    glow.addColorStop(0, "rgba(255,245,160,0.95)");
    glow.addColorStop(0.4, "rgba(255,210,80,0.45)");
    glow.addColorStop(1, "rgba(255,210,80,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(120, 34, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff4a8";
    ctx.fillRect(112, 27, 16, 15);
    ctx.strokeRect(112, 27, 16, 15);
    ctx.fillStyle = "#cf3a3a";
    ctx.beginPath();
    ctx.moveTo(108, 27);
    ctx.lineTo(120, 13);
    ctx.lineTo(132, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a36c3e";
    ctx.strokeStyle = "#4d2f18";
    ctx.lineWidth = 2.5;
    ctx.fillRect(62, 164, 24, 36);
    ctx.strokeRect(62, 164, 24, 36);
    for (let y = 171; y < 198; y += 7) {
      ctx.beginPath();
      ctx.moveTo(62, y);
      ctx.lineTo(86, y);
      ctx.stroke();
    }
  });

  // 3. HD Captain Sprite (72x72)
  makeCanvas(scene, "hd_captain", 72, 72, (ctx) => {
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(36, 56, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1d4b7a";
    ctx.strokeStyle = "#181d26";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, 34);
    ctx.quadraticCurveTo(14, 52, 24, 55);
    ctx.lineTo(48, 55);
    ctx.quadraticCurveTo(54, 48, 48, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#26649e";
    ctx.beginPath();
    ctx.roundRect(24, 28, 24, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(25, 42, 22, 5);

    ctx.strokeStyle = "#ff8c2b";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(46, 34);
    ctx.quadraticCurveTo(60, 24, 65, 14);
    ctx.stroke();
    ctx.strokeStyle = "#fff4c2";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(46, 34);
    ctx.quadraticCurveTo(60, 24, 65, 14);
    ctx.stroke();

    ctx.fillStyle = "#f2c399";
    ctx.strokeStyle = "#181d26";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(36, 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1a283b";
    ctx.beginPath();
    ctx.ellipse(36, 15, 16, 6, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(26, 14, 20, 4);
    ctx.fillStyle = "#181d26";
    ctx.fillRect(32, 21, 2.5, 3);
    ctx.fillRect(39, 21, 2.5, 3);
  });

  // 4. HD Iron Armada Armored Soldier (68x68)
  makeCanvas(scene, "hd_armada_soldier", 68, 68, (ctx) => {
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(34, 54, 17, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#b82833";
    ctx.strokeStyle = "#181d26";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(21, 30, 26, 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#7a8699";
    ctx.beginPath();
    ctx.roundRect(23, 28, 22, 18, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#566173";
    ctx.beginPath();
    ctx.roundRect(11, 28, 12, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#d93644";
    ctx.fillRect(14, 33, 6, 10);

    ctx.strokeStyle = "#4d3522";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(52, 54);
    ctx.lineTo(54, 14);
    ctx.stroke();
    ctx.fillStyle = "#b8c4d4";
    ctx.strokeStyle = "#181d26";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, 8);
    ctx.lineTo(60, 20);
    ctx.lineTo(48, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#d93644";
    ctx.beginPath();
    ctx.ellipse(34, 10, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#919eb3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(34, 21, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1b2029";
    ctx.fillRect(27, 20, 14, 3.5);
  });

  // 5. HD Striped Market Stall (108x84)
  makeCanvas(scene, "hd_market_stall", 108, 84, (ctx) => {
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.roundRect(10, 16, 92, 62, 8);
    ctx.fill();
    ctx.fillStyle = "#9c6639";
    ctx.strokeStyle = "#3a2210";
    ctx.lineWidth = 3;
    ctx.fillRect(10, 48, 88, 24);
    ctx.strokeRect(10, 48, 88, 24);
    const stripes = 6;
    const sw = 92 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#d14138" : "#f7ebd2";
      ctx.fillRect(8 + i * sw, 10, sw, 42);
    }
    ctx.strokeStyle = "#2b1d14";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 10, 92, 42);
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(8, 44, 92, 8);
  });

  // 6. HD Ancient Stone Shrine with Glowing Sigil (160x130)
  makeCanvas(scene, "hd_shrine_arch", 160, 130, (ctx) => {
    ctx.fillStyle = "#7a8594";
    ctx.strokeStyle = "#2d3440";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(10, 56, 140, 64, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#929dad";
    ctx.beginPath();
    ctx.roundRect(22, 66, 116, 46, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a5b0bf";
    ctx.fillRect(28, 20, 22, 66);
    ctx.strokeRect(28, 20, 22, 66);
    ctx.fillRect(110, 20, 22, 66);
    ctx.strokeRect(110, 20, 22, 66);

    ctx.fillStyle = "#8792a3";
    ctx.beginPath();
    ctx.roundRect(20, 8, 120, 22, 5);
    ctx.fill();
    ctx.stroke();

    // Crisp outlined moss tufts & hanging vines
    const drawMoss = (mx: number, my: number, mr: number) => {
      ctx.fillStyle = "#3f9c4b";
      ctx.strokeStyle = "#1e4d26";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#69c965";
      ctx.beginPath();
      ctx.arc(mx - mr * 0.25, my - mr * 0.25, mr * 0.45, 0, Math.PI * 2);
      ctx.fill();
    };
    drawMoss(28, 18, 7);
    drawMoss(38, 14, 6);
    drawMoss(126, 16, 7);
    drawMoss(134, 23, 5);
    drawMoss(122, 80, 6);

    const g = ctx.createRadialGradient(80, 76, 4, 80, 76, 36);
    g.addColorStop(0, "rgba(255, 220, 90, 0.95)");
    g.addColorStop(0.5, "rgba(45, 220, 235, 0.5)");
    g.addColorStop(1, "rgba(45, 220, 235, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(80, 76, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ffe580";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(80, 76, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(80, 58);
    ctx.lineTo(94, 76);
    ctx.lineTo(80, 94);
    ctx.lineTo(66, 76);
    ctx.closePath();
    ctx.stroke();
  });

  // 7. HD Cinderwake Fire Ring VFX (240x240)
  makeCanvas(scene, "hd_cinder_ring", 240, 240, (ctx) => {
    const outer = ctx.createRadialGradient(120, 120, 52, 120, 120, 114);
    outer.addColorStop(0, "rgba(255,140,20,0)");
    outer.addColorStop(0.45, "rgba(255,110,20,0.45)");
    outer.addColorStop(0.72, "rgba(255,195,55,0.85)");
    outer.addColorStop(0.84, "rgba(255,250,190,0.95)");
    outer.addColorStop(0.94, "rgba(255,95,20,0.6)");
    outer.addColorStop(1, "rgba(255,60,10,0)");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(120, 120, 114, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff5bd";
    ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(120, 120, 88, a, a + 0.65);
      ctx.stroke();
    }
  });

  // 8. Soft Particle Dot (16x16)
  makeCanvas(scene, "soft_particle", 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 1, 8, 8, 8);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.5, "rgba(255,255,255,0.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 16);
  });
}

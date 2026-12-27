import Phaser from "phaser";

const HD = 4;

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = Math.round(w * HD);
  c.height = Math.round(h * HD);
  const g = c.getContext("2d");
  if (!g) throw new Error("Canvas 2D is required for Galewake sprites");
  g.scale(HD, HD);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  return { c, g };
}

function add(scene: Phaser.Scene, key: string, c: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, c);
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

function ellipse(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  lw = 3,
): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.stroke();
  }
}

function palm(g: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.strokeStyle = "#8A5A2B";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, 12);
  g.quadraticCurveTo(5, -8, 2, -26);
  g.stroke();
  g.fillStyle = "#2F9A4A";
  for (const [dx, dy, rot] of [
    [-18, -20, -0.8],
    [18, -20, 0.8],
    [-11, -30, -0.3],
    [13, -30, 0.4],
    [0, -36, 0],
  ] as const) {
    g.save();
    g.translate(dx, dy);
    g.rotate(rot);
    g.beginPath();
    g.ellipse(0, 0, 16, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();
}

function shade(hex: string, delta: number): string {
  const n = hex.replace("#", "");
  const num = Number.parseInt(n, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function generateCustomTextures(scene: Phaser.Scene): void {
  makeAtoll(scene);
  makeObservatory(scene);
  makeCaldera(scene);
  makeGlacier(scene);
  makeRipple(scene);
  makeShoal(scene);
  makeGeyser(scene);
  makeGyre(scene);
  makeChest(scene);
  makeBeacon(scene);
  makePort(scene);
  makeCrate(scene);
  makeBarrel(scene);
  makeCoin(scene);
  makeRing(scene);
  makeFort(scene);
  makeTower(scene);
  makeDock(scene);
  makeWreck(scene);
  makeCannonball(scene, "cannonball", "#2A2422");
  makeCannonball(scene, "cannonball-enemy", "#C42828");
  makePennant(scene);
  makeVane(scene);
  makeFoam(scene);
  makeSearchlight(scene);
  makeHeart(scene);
  makeGustCone(scene);
  makeSmoke(scene);
  makeSpark(scene);
  makeSplinter(scene);
  makeSplash(scene);
  makeAlbatrossFittings(scene);
  makeCutter(scene, "cutter-albatross", {
    hull: "#C47A3A",
    hullDark: "#8A4E22",
    sail: "#FFF6E3",
    sailShade: "#F2E6CC",
    trim: "#C8923B",
    vane: true,
  });
  makeCutter(scene, "cutter-raider", {
    hull: "#3A2428",
    hullDark: "#1A1012",
    sail: "#8B1E2D",
    sailShade: "#5C121C",
    trim: "#2A2422",
    vane: false,
    skull: true,
  });
  makeCutter(scene, "cutter-merchant", {
    hull: "#C8923B",
    hullDark: "#8A5A2B",
    sail: "#F2B705",
    sailShade: "#D4A017",
    trim: "#FAF3E3",
    vane: false,
  });
  makeCutter(scene, "cutter-live", {
    hull: "#1FA97C",
    hullDark: "#147A58",
    sail: "#E5FFF4",
    sailShade: "#C8F5E4",
    trim: "#C8923B",
    vane: false,
  });
  makeCutter(scene, "cutter-ironclad", {
    hull: "#5C6670",
    hullDark: "#2F3840",
    sail: "#8A939C",
    sailShade: "#6B747C",
    trim: "#C8923B",
    vane: false,
    ironclad: true,
  });
}

function makeCutter(
  scene: Phaser.Scene,
  key: string,
  opts: {
    hull: string;
    hullDark: string;
    sail: string;
    sailShade: string;
    trim: string;
    vane: boolean;
    ironclad?: boolean;
    skull?: boolean;
  },
): void {
  const { c, g } = canvas(140, 196);
  g.save();
  g.translate(70, 104);

  g.fillStyle = "rgba(14, 91, 138, 0.22)";
  g.beginPath();
  g.ellipse(4, 22, 38, 58, 0, 0, Math.PI * 2);
  g.fill();

  g.beginPath();
  g.moveTo(0, -82);
  g.quadraticCurveTo(32, -54, 34, -8);
  g.quadraticCurveTo(36, 48, 20, 70);
  g.quadraticCurveTo(0, 84, -20, 70);
  g.quadraticCurveTo(-36, 48, -34, -8);
  g.quadraticCurveTo(-32, -54, 0, -82);
  g.closePath();
  g.fillStyle = opts.hull;
  g.fill();
  g.strokeStyle = opts.hullDark;
  g.lineWidth = 4;
  g.stroke();

  g.beginPath();
  g.moveTo(0, -66);
  g.quadraticCurveTo(20, -44, 22, -6);
  g.quadraticCurveTo(22, 40, 13, 56);
  g.quadraticCurveTo(0, 66, -13, 56);
  g.quadraticCurveTo(-22, 40, -22, -6);
  g.quadraticCurveTo(-20, -44, 0, -66);
  g.closePath();
  g.fillStyle = opts.ironclad ? "#7A848E" : "#E8C48A";
  g.fill();

  g.strokeStyle = "rgba(90,52,22,0.35)";
  g.lineWidth = 1.5;
  for (let y = -28; y <= 36; y += 10) {
    g.beginPath();
    g.moveTo(-16, y);
    g.lineTo(16, y);
    g.stroke();
  }

  g.fillStyle = "#5C6670";
  g.fillRect(-28, -6, 10, 16);
  g.fillRect(18, -6, 10, 16);
  g.fillStyle = "#C8923B";
  g.fillRect(-30, -2, 8, 8);
  g.fillRect(22, -2, 8, 8);

  g.fillStyle = opts.trim;
  g.fillRect(-3.5, -58, 7, 112);

  g.beginPath();
  g.moveTo(0, -54);
  g.quadraticCurveTo(34, -18, 30, 8);
  g.quadraticCurveTo(18, 34, 0, 32);
  g.closePath();
  g.fillStyle = opts.sail;
  g.fill();
  g.strokeStyle = opts.sailShade;
  g.lineWidth = 2;
  g.stroke();

  g.beginPath();
  g.moveTo(0, -50);
  g.quadraticCurveTo(-28, -16, -24, 10);
  g.quadraticCurveTo(-12, 28, 0, 26);
  g.closePath();
  g.fillStyle = opts.sailShade;
  g.fill();

  g.beginPath();
  g.moveTo(0, -18);
  g.quadraticCurveTo(22, 2, 18, 22);
  g.lineTo(0, 20);
  g.closePath();
  g.fillStyle = opts.sail;
  g.globalAlpha = 0.9;
  g.fill();
  g.globalAlpha = 1;

  if (opts.skull) {
    g.fillStyle = "#FAF3E3";
    g.beginPath();
    g.arc(10, -8, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2A2422";
    g.fillRect(6, -10, 3, 3);
    g.fillRect(12, -10, 3, 3);
  }

  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(3, -58);
  g.lineTo(20, -50);
  g.lineTo(3, -42);
  g.closePath();
  g.fill();

  if (opts.vane) {
    g.beginPath();
    g.arc(0, -74, 10, 0, Math.PI * 2);
    g.fillStyle = "#F2B705";
    g.fill();
    g.strokeStyle = "#C8923B";
    g.lineWidth = 2;
    g.stroke();
  }

  g.restore();
  add(scene, key, c);
}

function surfRing(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.strokeStyle = "rgba(232,251,255,0.92)";
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(255,246,227,0.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(x, y, rx + 8, ry + 6, 0, 0, Math.PI * 2);
  g.stroke();
}

function makeAtoll(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 260);
  surfRing(g, 140, 142, 118, 92);
  ellipse(g, 140, 142, 112, 86, "#E8C98A", "#D4B06A", 4);
  ellipse(g, 140, 136, 98, 74, "#F6E4B8");
  ellipse(g, 124, 124, 46, 32, "#3CB56A");
  palm(g, 98, 126, 1.2);
  palm(g, 164, 116, 1.02);
  add(scene, "island-atoll", c);
}

function makeObservatory(scene: Phaser.Scene): void {
  const { c, g } = canvas(300, 260);
  surfRing(g, 150, 142, 124, 92);
  ellipse(g, 150, 140, 116, 84, "#E2C992", "#C8923B", 4);
  g.fillStyle = "#CDB892";
  g.fillRect(124, 86, 52, 78);
  ellipse(g, 150, 64, 38, 30, "#F2B705", "#C8923B", 4);
  palm(g, 92, 150, 0.7);
  add(scene, "island-observatory", c);
}

function makeCaldera(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 250);
  surfRing(g, 140, 138, 118, 90);
  ellipse(g, 140, 136, 112, 84, "#3A3330", "#2A2422", 5);
  ellipse(g, 140, 128, 44, 30, "#F2B705");
  ellipse(g, 140, 128, 28, 18, "#E85D3F");
  add(scene, "island-caldera", c);
}

function makeGlacier(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 250);
  surfRing(g, 140, 158, 112, 64);
  ellipse(g, 140, 158, 104, 56, "#D7F4FA", "#9ED7E6", 4);
  g.fillStyle = "#F4FDFF";
  g.beginPath();
  g.moveTo(74, 158);
  g.lineTo(116, 42);
  g.lineTo(142, 158);
  g.fill();
  g.fillStyle = "#D5F3FA";
  g.beginPath();
  g.moveTo(124, 158);
  g.lineTo(168, 28);
  g.lineTo(208, 158);
  g.fill();
  add(scene, "island-glacier", c);
}

function makeRipple(scene: Phaser.Scene): void {
  const { c, g } = canvas(180, 120);
  g.strokeStyle = "rgba(232,251,255,0.7)";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(90, 60, 70, 38, 0, 0, Math.PI * 2);
  g.stroke();
  add(scene, "island-ripple", c);
}

function makeShoal(scene: Phaser.Scene): void {
  const { c, g } = canvas(140, 120);
  g.fillStyle = "#8B1E2D";
  g.beginPath();
  g.moveTo(24, 86);
  g.lineTo(48, 22);
  g.lineTo(70, 80);
  g.lineTo(92, 18);
  g.lineTo(118, 88);
  g.closePath();
  g.fill();
  g.strokeStyle = "#5C121C";
  g.lineWidth = 3;
  g.stroke();
  add(scene, "hazard-shoal", c);
}

function makeGeyser(scene: Phaser.Scene): void {
  const { c, g } = canvas(140, 140);
  ellipse(g, 70, 70, 48, 48, "rgba(40,199,212,0.25)", "#E8FBFF", 4);
  add(scene, "hazard-geyser", c);
}

function makeGyre(scene: Phaser.Scene): void {
  const { c, g } = canvas(220, 220);
  g.strokeStyle = "rgba(14,91,138,0.85)";
  g.lineWidth = 8;
  g.beginPath();
  g.arc(110, 110, 48, 0.4, 4.2);
  g.stroke();
  add(scene, "hazard-gyre", c);
}

function makeChest(scene: Phaser.Scene): void {
  const { c, g } = canvas(64, 52);
  g.fillStyle = "#C8923B";
  g.fillRect(8, 18, 48, 26);
  g.fillStyle = "#8A5A2B";
  g.fillRect(8, 18, 48, 8);
  g.fillStyle = "#F2B705";
  g.fillRect(28, 28, 8, 8);
  add(scene, "prop-chest", c);
}

function makeBeacon(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 72);
  g.fillStyle = "#C8923B";
  g.fillRect(20, 18, 8, 46);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(28, 18);
  g.lineTo(44, 26);
  g.lineTo(28, 34);
  g.fill();
  add(scene, "prop-beacon", c);
}

function makePort(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 220);
  ellipse(g, 140, 120, 120, 78, "#F3E2B4", "#C8923B", 4);
  g.fillStyle = "#8A5A2B";
  g.fillRect(28, 118, 90, 22);
  g.fillStyle = "#FAF3E3";
  g.fillRect(168, 48, 22, 78);
  g.fillStyle = "#F2B705";
  g.fillRect(162, 36, 34, 16);
  add(scene, "home-port", c);
}

function makeCrate(scene: Phaser.Scene): void {
  const { c, g } = canvas(72, 64);
  g.fillStyle = "#C8923B";
  g.fillRect(10, 14, 52, 40);
  g.strokeStyle = "#8A5A2B";
  g.lineWidth = 3;
  g.strokeRect(10, 14, 52, 40);
  g.fillStyle = "#F2B705";
  g.fillRect(30, 28, 12, 12);
  add(scene, "sea-crate", c);
  add(scene, "salvage-crate", c);
}

function makeBarrel(scene: Phaser.Scene): void {
  const { c, g } = canvas(56, 64);
  ellipse(g, 28, 34, 18, 24, "#8A5A2B", "#5A3416", 3);
  g.strokeStyle = "#C8923B";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(12, 26);
  g.lineTo(44, 26);
  g.moveTo(12, 42);
  g.lineTo(44, 42);
  g.stroke();
  add(scene, "sea-barrel", c);
}

function makeCoin(scene: Phaser.Scene): void {
  const { c, g } = canvas(36, 36);
  ellipse(g, 18, 18, 14, 14, "#F2B705", "#C8923B", 3);
  g.fillStyle = "#FFF6E3";
  g.font = "bold 14px sans-serif";
  g.fillText("G", 13, 23);
  add(scene, "gold-coin", c);
}

function makeRing(scene: Phaser.Scene): void {
  const { c, g } = canvas(140, 140);
  g.strokeStyle = "rgba(242,183,5,0.95)";
  g.lineWidth = 10;
  g.beginPath();
  g.arc(70, 70, 48, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(255,246,227,0.8)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(70, 70, 36, 0, Math.PI * 2);
  g.stroke();
  add(scene, "wind-ring", c);
}

function makeFort(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 240);
  surfRing(g, 140, 142, 118, 86);
  ellipse(g, 140, 142, 112, 80, "#E2C992", "#C8923B", 4);
  ellipse(g, 140, 138, 78, 54, "#D7C39A");
  g.fillStyle = "#9A9386";
  g.beginPath();
  g.moveTo(78, 168);
  g.lineTo(86, 78);
  g.lineTo(194, 78);
  g.lineTo(202, 168);
  g.closePath();
  g.fill();
  g.strokeStyle = "#5E584E";
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = "#7D766A";
  for (let x = 86; x <= 186; x += 20) {
    g.fillRect(x, 62, 14, 20);
  }
  g.fillStyle = "#6E685C";
  g.fillRect(118, 108, 44, 60);
  g.fillStyle = "#2A2422";
  g.fillRect(132, 128, 16, 40);
  g.fillStyle = "#C8923B";
  g.fillRect(96, 96, 18, 10);
  g.fillRect(166, 96, 18, 10);
  g.fillStyle = "#E85D3F";
  g.fillRect(136, 42, 6, 28);
  g.beginPath();
  g.moveTo(142, 42);
  g.lineTo(168, 52);
  g.lineTo(142, 62);
  g.fill();
  add(scene, "pirate-fort", c);
}

function makeTower(scene: Phaser.Scene): void {
  const { c, g } = canvas(110, 140);
  g.fillStyle = "rgba(14,91,138,0.18)";
  g.beginPath();
  g.ellipse(55, 118, 28, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#9A9386";
  g.fillRect(32, 48, 46, 72);
  g.strokeStyle = "#5E584E";
  g.lineWidth = 3;
  g.strokeRect(32, 48, 46, 72);
  g.fillStyle = "#7D766A";
  g.fillRect(26, 34, 58, 18);
  for (let x = 28; x <= 74; x += 14) g.fillRect(x, 24, 10, 14);
  g.fillStyle = "#2A2422";
  g.fillRect(48, 70, 14, 12);
  g.fillStyle = "#C8923B";
  g.fillRect(62, 72, 22, 8);
  g.fillStyle = "#5C6670";
  g.beginPath();
  g.arc(86, 76, 5, 0, Math.PI * 2);
  g.fill();
  add(scene, "fort-tower", c);
}

function makeDock(scene: Phaser.Scene): void {
  const { c, g } = canvas(180, 100);
  g.fillStyle = "#8A5A2B";
  g.fillRect(12, 38, 156, 34);
  g.fillStyle = "#C8923B";
  for (let x = 20; x < 160; x += 16) g.fillRect(x, 38, 7, 34);
  g.fillStyle = "#F2B705";
  g.beginPath();
  g.arc(28, 28, 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#FAF3E3";
  g.fillRect(24, 18, 8, 16);
  add(scene, "outpost-dock", c);
}

function makeWreck(scene: Phaser.Scene): void {
  const { c, g } = canvas(160, 110);
  g.fillStyle = "#5A3416";
  g.beginPath();
  g.moveTo(18, 68);
  g.quadraticCurveTo(80, 18, 142, 72);
  g.lineTo(126, 88);
  g.quadraticCurveTo(80, 54, 32, 86);
  g.closePath();
  g.fill();
  g.strokeStyle = "#3A2410";
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = "#C8923B";
  g.fillRect(70, 48, 28, 20);
  g.fillStyle = "#F2B705";
  g.fillRect(76, 54, 16, 10);
  add(scene, "treasure-wreck", c);
}

function makeCannonball(scene: Phaser.Scene, key: string, color: string): void {
  const { c, g } = canvas(28, 28);
  ellipse(g, 14, 14, 10, 10, color, shade(color, -30), 2);
  add(scene, key, c);
}

function makePennant(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 36);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(6, 6);
  g.lineTo(42, 16);
  g.lineTo(6, 28);
  g.fill();
  add(scene, "bounty-pennant", c);
}

function makeVane(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 48);
  ellipse(g, 24, 24, 16, 16, "#F2B705", "#C8923B", 3);
  add(scene, "sun-vane", c);
}

function makeFoam(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 28);
  ellipse(g, 24, 14, 18, 8, "rgba(232,251,255,0.85)");
  add(scene, "wake-foam", c);
}

function makeSearchlight(scene: Phaser.Scene): void {
  const { c, g } = canvas(180, 70);
  g.fillStyle = "rgba(255,246,227,0.18)";
  g.beginPath();
  g.moveTo(8, 35);
  g.lineTo(170, 8);
  g.lineTo(170, 62);
  g.fill();
  add(scene, "searchlight", c);
}

function makeHeart(scene: Phaser.Scene): void {
  const { c, g } = canvas(36, 32);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.arc(12, 12, 8, 0, Math.PI * 2);
  g.arc(24, 12, 8, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(5, 14);
  g.lineTo(18, 30);
  g.lineTo(31, 14);
  g.fill();
  add(scene, "repair-heart", c);
}

function makeGustCone(scene: Phaser.Scene): void {
  const { c, g } = canvas(90, 140);
  const grad = g.createLinearGradient(45, 10, 45, 130);
  grad.addColorStop(0, "rgba(255,246,227,0.0)");
  grad.addColorStop(0.4, "rgba(255,246,227,0.55)");
  grad.addColorStop(1, "rgba(242,183,5,0.15)");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(45, 8);
  g.lineTo(78, 128);
  g.lineTo(12, 128);
  g.closePath();
  g.fill();
  add(scene, "gust-cone", c);
}

function makeSmoke(scene: Phaser.Scene): void {
  const { c, g } = canvas(64, 64);
  const glow = g.createRadialGradient(32, 32, 4, 32, 32, 28);
  glow.addColorStop(0, "rgba(255,246,227,0.95)");
  glow.addColorStop(1, "rgba(255,246,227,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fill();
  add(scene, "smoke1", c);
  add(scene, "smoke2", c);
}

function makeSpark(scene: Phaser.Scene): void {
  const { c, g } = canvas(32, 32);
  g.fillStyle = "#F2B705";
  g.beginPath();
  g.arc(16, 16, 8, 0, Math.PI * 2);
  g.fill();
  add(scene, "spark", c);
  add(scene, "star", c);
  add(scene, "light", c);
}

function makeSplinter(scene: Phaser.Scene): void {
  const { c, g } = canvas(28, 18);
  g.fillStyle = "#8A5A2B";
  g.fillRect(4, 6, 20, 6);
  add(scene, "splinter", c);
}

function makeSplash(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 32);
  ellipse(g, 24, 18, 16, 8, "rgba(232,251,255,0.9)");
  add(scene, "splash", c);
}

function makeAlbatrossFittings(scene: Phaser.Scene): void {
  void scene;
}

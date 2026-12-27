import Phaser from "phaser";

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("Canvas 2D is required for Galewake sprites");
  return { c, g };
}

function add(scene: Phaser.Scene, key: string, c: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, c);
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
  g.moveTo(0, 10);
  g.quadraticCurveTo(4, -6, 2, -22);
  g.stroke();
  g.fillStyle = "#2F9A4A";
  for (const [dx, dy, rot] of [
    [-16, -18, -0.8],
    [16, -18, 0.8],
    [-10, -28, -0.3],
    [12, -28, 0.4],
    [0, -32, 0],
  ] as const) {
    g.save();
    g.translate(dx, dy);
    g.rotate(rot);
    g.beginPath();
    g.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();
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
  makePennant(scene);
  makeVane(scene);
  makeFoam(scene);
  makeSearchlight(scene);
  makeHeart(scene);
  makeCloud(scene);
  makeAlbatrossFittings(scene);
  makeCutter(scene, "cutter-albatross", {
    hull: "#C47A3A",
    hullDark: "#8A4E22",
    sail: "#FFF6E3",
    sailShade: "#F2E6CC",
    trim: "#C8923B",
    vane: true,
  });
  const rivals: Array<[string, string, string]> = [
    ["cutter-mira", "#3E8F7A", "#E8FBFF"],
    ["cutter-kairo", "#D4783A", "#FFF1C9"],
    ["cutter-tala", "#C45B6A", "#FFE8EE"],
    ["cutter-solen", "#4F7FB5", "#E4F1FF"],
    ["cutter-renji", "#8A6A3B", "#F7E7C1"],
    ["cutter-nora", "#2F9A6A", "#E5FFF4"],
    ["cutter-veyra", "#B5523A", "#FFE4D6"],
    ["cutter-bryn", "#6A5A9A", "#F0E9FF"],
  ];
  for (const [key, hull, sail] of rivals) {
    makeCutter(scene, key, {
      hull,
      hullDark: shade(hull, -28),
      sail,
      sailShade: shade(sail, -18),
      trim: "#C8923B",
      vane: false,
    });
  }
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

function shade(hex: string, delta: number): string {
  const n = hex.replace("#", "");
  const num = Number.parseInt(n, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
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
  },
): void {
  const { c, g } = canvas(120, 168);
  g.save();
  g.translate(60, 88);

  g.fillStyle = "rgba(14, 91, 138, 0.22)";
  g.beginPath();
  g.ellipse(4, 18, 34, 52, 0, 0, Math.PI * 2);
  g.fill();

  g.beginPath();
  g.moveTo(0, -72);
  g.quadraticCurveTo(28, -48, 30, -8);
  g.quadraticCurveTo(32, 42, 18, 62);
  g.quadraticCurveTo(0, 74, -18, 62);
  g.quadraticCurveTo(-32, 42, -30, -8);
  g.quadraticCurveTo(-28, -48, 0, -72);
  g.closePath();
  g.fillStyle = opts.hull;
  g.fill();
  g.strokeStyle = opts.hullDark;
  g.lineWidth = 4;
  g.stroke();

  g.beginPath();
  g.moveTo(0, -58);
  g.quadraticCurveTo(18, -40, 20, -6);
  g.quadraticCurveTo(20, 36, 12, 50);
  g.quadraticCurveTo(0, 58, -12, 50);
  g.quadraticCurveTo(-20, 36, -20, -6);
  g.quadraticCurveTo(-18, -40, 0, -58);
  g.closePath();
  g.fillStyle = opts.ironclad ? "#7A848E" : "#E8C48A";
  g.fill();

  if (opts.ironclad) {
    g.fillStyle = "#C8923B";
    g.fillRect(-16, -8, 32, 6);
    g.fillRect(-14, 10, 28, 5);
    g.fillStyle = "#2F3840";
    g.fillRect(-10, -28, 20, 16);
  }

  g.fillStyle = opts.trim;
  g.fillRect(-3, -50, 6, 96);

  g.beginPath();
  g.moveTo(0, -46);
  g.lineTo(26, -8);
  g.lineTo(0, 28);
  g.closePath();
  g.fillStyle = opts.sail;
  g.fill();
  g.strokeStyle = opts.sailShade;
  g.lineWidth = 2;
  g.stroke();
  g.beginPath();
  g.moveTo(0, -46);
  g.lineTo(-18, -6);
  g.lineTo(0, 22);
  g.closePath();
  g.fillStyle = opts.sailShade;
  g.fill();

  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(3, -50);
  g.lineTo(18, -44);
  g.lineTo(3, -38);
  g.closePath();
  g.fill();

  if (opts.vane) {
    g.beginPath();
    g.arc(0, -64, 9, 0, Math.PI * 2);
    g.fillStyle = "#F2B705";
    g.fill();
    g.strokeStyle = "#C8923B";
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = "#183244";
    g.beginPath();
    g.moveTo(0, -72);
    g.lineTo(0, -56);
    g.moveTo(-8, -64);
    g.lineTo(8, -64);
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
  ellipse(g, 132, 128, 70, 50, "#FBECC8");
  ellipse(g, 124, 124, 46, 32, "#3CB56A");
  ellipse(g, 158, 140, 30, 22, "#2F9A4A");
  ellipse(g, 108, 146, 18, 12, "#48C46E");
  palm(g, 98, 126, 1.2);
  palm(g, 164, 116, 1.02);
  palm(g, 136, 108, 0.78);
  g.fillStyle = "#C8923B";
  g.fillRect(128, 154, 24, 16);
  g.fillStyle = "#8A5A2B";
  g.fillRect(128, 154, 24, 5);
  g.fillStyle = "#F2B705";
  g.fillRect(137, 160, 6, 6);
  add(scene, "island-atoll", c);
}

function makeObservatory(scene: Phaser.Scene): void {
  const { c, g } = canvas(300, 260);
  surfRing(g, 150, 142, 124, 92);
  ellipse(g, 150, 140, 116, 84, "#E2C992", "#C8923B", 4);
  ellipse(g, 150, 134, 98, 68, "#F3E2B4");
  g.fillStyle = "#CDB892";
  g.fillRect(124, 86, 52, 78);
  g.fillStyle = "#E8D7B0";
  g.fillRect(118, 76, 64, 18);
  g.fillStyle = "#B9A57C";
  g.fillRect(132, 108, 12, 22);
  g.fillRect(156, 108, 12, 22);
  ellipse(g, 150, 64, 38, 30, "#F2B705", "#C8923B", 4);
  ellipse(g, 150, 64, 22, 18, "#FFE58A");
  g.strokeStyle = "#8A5A2B";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(150, 64, 16, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(150, 46);
  g.lineTo(150, 82);
  g.moveTo(132, 64);
  g.lineTo(168, 64);
  g.stroke();
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(150, 26);
  g.lineTo(160, 48);
  g.lineTo(140, 48);
  g.closePath();
  g.fill();
  palm(g, 92, 150, 0.7);
  add(scene, "island-observatory", c);
}

function makeCaldera(scene: Phaser.Scene): void {
  const { c, g } = canvas(280, 250);
  surfRing(g, 140, 138, 118, 90);
  ellipse(g, 140, 136, 112, 84, "#3A3330", "#2A2422", 5);
  ellipse(g, 140, 130, 92, 68, "#4E433E");
  ellipse(g, 140, 128, 44, 30, "#F2B705");
  ellipse(g, 140, 128, 28, 18, "#E85D3F");
  ellipse(g, 140, 126, 12, 8, "#FFF6E3");
  g.fillStyle = "#2A2422";
  g.beginPath();
  g.moveTo(52, 128);
  g.lineTo(78, 62);
  g.lineTo(104, 126);
  g.fill();
  g.fillStyle = "#5A4A44";
  g.beginPath();
  g.moveTo(70, 118);
  g.lineTo(78, 78);
  g.lineTo(90, 118);
  g.fill();
  g.fillStyle = "#2A2422";
  g.beginPath();
  g.moveTo(176, 126);
  g.lineTo(210, 58);
  g.lineTo(228, 130);
  g.fill();
  g.fillStyle = "#C8923B";
  g.fillRect(124, 156, 28, 12);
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
  g.closePath();
  g.fill();
  g.fillStyle = "#D5F3FA";
  g.beginPath();
  g.moveTo(124, 158);
  g.lineTo(168, 28);
  g.lineTo(208, 158);
  g.closePath();
  g.fill();
  g.fillStyle = "#BFEAF4";
  g.beginPath();
  g.moveTo(150, 90);
  g.lineTo(168, 28);
  g.lineTo(184, 96);
  g.closePath();
  g.fill();
  g.fillStyle = "#8A5A2B";
  g.fillRect(104, 156, 58, 16);
  g.fillStyle = "#C8923B";
  g.fillRect(110, 150, 20, 10);
  g.fillStyle = "#E8FBFF";
  g.fillRect(148, 160, 10, 8);
  add(scene, "island-glacier", c);
}

function makeRipple(scene: Phaser.Scene): void {
  const { c, g } = canvas(180, 120);
  g.strokeStyle = "rgba(232,251,255,0.7)";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(90, 60, 70, 38, 0, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(255,246,227,0.4)";
  g.beginPath();
  g.ellipse(90, 60, 52, 26, 0, 0, Math.PI * 2);
  g.stroke();
  add(scene, "island-ripple", c);
}

function makeShoal(scene: Phaser.Scene): void {
  const { c, g } = canvas(140, 120);
  g.fillStyle = "rgba(232,251,255,0.85)";
  ellipse(g, 70, 68, 58, 36, "rgba(232,251,255,0.7)");
  g.fillStyle = "#E36A5A";
  g.beginPath();
  g.moveTo(28, 78);
  g.lineTo(48, 28);
  g.lineTo(70, 74);
  g.closePath();
  g.fill();
  g.fillStyle = "#D45348";
  g.beginPath();
  g.moveTo(58, 82);
  g.lineTo(86, 22);
  g.lineTo(112, 80);
  g.closePath();
  g.fill();
  g.strokeStyle = "#FFF6E3";
  g.lineWidth = 3;
  g.stroke();
  add(scene, "hazard-shoal", c);
}

function makeGeyser(scene: Phaser.Scene): void {
  const { c, g } = canvas(140, 140);
  ellipse(g, 70, 70, 48, 48, "rgba(40,199,212,0.25)", "#E8FBFF", 4);
  ellipse(g, 70, 70, 22, 22, "rgba(91,231,196,0.55)");
  g.fillStyle = "#FFF6E3";
  for (const [x, y, r] of [
    [52, 58, 5],
    [84, 62, 4],
    [70, 86, 6],
    [60, 78, 3],
  ] as const) {
    ellipse(g, x, y, r, r, "#FFF6E3");
  }
  add(scene, "hazard-geyser", c);
}

function makeGyre(scene: Phaser.Scene): void {
  const { c, g } = canvas(220, 220);
  g.strokeStyle = "rgba(14,91,138,0.85)";
  g.lineWidth = 8;
  for (let i = 0; i < 4; i += 1) {
    g.beginPath();
    g.arc(110, 110, 28 + i * 18, i * 0.6, i * 0.6 + Math.PI * 1.4);
    g.stroke();
  }
  ellipse(g, 110, 110, 18, 18, "rgba(14,91,138,0.55)");
  add(scene, "hazard-gyre", c);
}

function makeChest(scene: Phaser.Scene): void {
  const { c, g } = canvas(64, 52);
  g.fillStyle = "#8A5A2B";
  g.fillRect(8, 18, 48, 26);
  g.fillStyle = "#C8923B";
  g.fillRect(8, 12, 48, 12);
  g.fillStyle = "#F2B705";
  g.fillRect(28, 22, 8, 10);
  g.strokeStyle = "#183244";
  g.lineWidth = 2;
  g.strokeRect(8, 12, 48, 32);
  add(scene, "prop-chest", c);
}

function makeBeacon(scene: Phaser.Scene): void {
  const { c, g } = canvas(48, 72);
  g.fillStyle = "#C8923B";
  g.fillRect(20, 22, 8, 42);
  ellipse(g, 24, 18, 12, 12, "#F2B705", "#C8923B", 3);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(24, 4);
  g.lineTo(30, 16);
  g.lineTo(18, 16);
  g.closePath();
  g.fill();
  add(scene, "prop-beacon", c);
}

function makePort(scene: Phaser.Scene): void {
  const { c, g } = canvas(320, 220);
  ellipse(g, 160, 120, 140, 80, "#F3E2B8", "#C8923B", 5);
  g.fillStyle = "#8A5A2B";
  g.fillRect(18, 108, 128, 30);
  g.fillStyle = "#C8923B";
  for (let i = 0; i < 7; i += 1) g.fillRect(24 + i * 17, 112, 10, 22);
  g.strokeStyle = "#6B4420";
  g.lineWidth = 2;
  g.strokeRect(18, 108, 128, 30);
  g.fillStyle = "#FAF3E3";
  g.fillRect(188, 70, 54, 70);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(184, 72);
  g.lineTo(215, 42);
  g.lineTo(246, 72);
  g.closePath();
  g.fill();
  g.fillStyle = "#F2B705";
  g.fillRect(206, 92, 16, 16);
  add(scene, "home-port", c);
}

function makeCrate(scene: Phaser.Scene): void {
  const { c, g } = canvas(56, 48);
  g.fillStyle = "#C8923B";
  g.fillRect(6, 10, 44, 30);
  g.strokeStyle = "#8A5A2B";
  g.lineWidth = 3;
  g.strokeRect(6, 10, 44, 30);
  g.beginPath();
  g.moveTo(6, 10);
  g.lineTo(50, 40);
  g.moveTo(50, 10);
  g.lineTo(6, 40);
  g.stroke();
  add(scene, "salvage-crate", c);
}

function makePennant(scene: Phaser.Scene): void {
  const { c, g } = canvas(36, 48);
  g.fillStyle = "#D63B3B";
  g.beginPath();
  g.moveTo(6, 6);
  g.lineTo(30, 16);
  g.lineTo(6, 26);
  g.closePath();
  g.fill();
  g.fillStyle = "#C8923B";
  g.fillRect(4, 4, 4, 40);
  add(scene, "bounty-pennant", c);
}

function makeVane(scene: Phaser.Scene): void {
  const { c, g } = canvas(36, 36);
  ellipse(g, 18, 18, 14, 14, "#F2B705", "#C8923B", 3);
  g.strokeStyle = "#183244";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(18, 6);
  g.lineTo(18, 30);
  g.moveTo(6, 18);
  g.lineTo(30, 18);
  g.stroke();
  add(scene, "sun-vane", c);
}

function makeFoam(scene: Phaser.Scene): void {
  const { c, g } = canvas(64, 64);
  ellipse(g, 32, 32, 22, 14, "rgba(232,251,255,0.7)");
  add(scene, "wake-foam", c);
}

function makeSearchlight(scene: Phaser.Scene): void {
  const { c, g } = canvas(220, 220);
  const grd = g.createRadialGradient(20, 110, 8, 160, 110, 180);
  grd.addColorStop(0, "rgba(242,183,5,0.55)");
  grd.addColorStop(1, "rgba(242,183,5,0)");
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(16, 110);
  g.lineTo(210, 30);
  g.lineTo(210, 190);
  g.closePath();
  g.fill();
  add(scene, "searchlight", c);
}

function makeHeart(scene: Phaser.Scene): void {
  const { c, g } = canvas(36, 32);
  g.fillStyle = "#E85D3F";
  g.beginPath();
  g.moveTo(18, 28);
  g.bezierCurveTo(4, 18, 2, 8, 10, 6);
  g.bezierCurveTo(14, 5, 18, 10, 18, 10);
  g.bezierCurveTo(18, 10, 22, 5, 26, 6);
  g.bezierCurveTo(34, 8, 32, 18, 18, 28);
  g.fill();
  add(scene, "icon-heart", c);
}

function makeCloud(scene: Phaser.Scene): void {
  const { c, g } = canvas(260, 180);
  const puff = (x: number, y: number, rx: number, ry: number, a: number) => {
    const grd = g.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    grd.addColorStop(0, `rgba(255,250,236,${a})`);
    grd.addColorStop(0.55, `rgba(255,246,227,${a * 0.82})`);
    grd.addColorStop(1, "rgba(255,246,227,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  puff(96, 104, 78, 52, 0.95);
  puff(156, 96, 72, 50, 0.92);
  puff(128, 74, 64, 46, 0.96);
  puff(78, 86, 48, 34, 0.8);
  puff(176, 112, 50, 32, 0.78);
  add(scene, "mist-cloud", c);
}

function makeAlbatrossFittings(scene: Phaser.Scene): void {
  const { c, g } = canvas(80, 120);
  g.strokeStyle = "#C8923B";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(40, 18);
  g.lineTo(40, 100);
  g.stroke();
  ellipse(g, 40, 22, 8, 8, "#F2B705", "#C8923B", 2);
  add(scene, "albatross-mast", c);
}

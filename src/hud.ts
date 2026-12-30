import Phaser from "phaser";
import { compassNeedleTip } from "./ui/compassNeedle";

export interface HudConfig {
  style: "pixel" | "illustrated";
  mode: "sea" | "island";
  locationLabel: string;
  echoName: string;
  echoColor: number;
  echoColorHex: string;
  heatLevel: number;
  hearts: number;
  gold: number;
  needles: { goldDeg: number; crimsonDeg: number; cyanDeg: number };
  hideTouchControls?: boolean;
}

export function renderGalewakeHud(scene: Phaser.Scene, cfg: HudConfig) {
  const isPixel = cfg.style === "pixel";
  const fontFamily = isPixel ? "'Courier New', monospace" : "'Trebuchet MS', 'Segoe UI', sans-serif";
  const depth = 1000;
  const g = scene.add.graphics().setDepth(depth);

  // 1. TOP-LEFT: TRI-NEEDLE WINDGLASS COMPASS
  const cx = 66;
  const cy = 64;
  const r = 44;

  g.fillStyle(0x060b12, 0.55);
  g.fillCircle(cx + 2, cy + 4, r + 4);

  g.fillStyle(isPixel ? 0x8f6629 : 0x9e7430, 1);
  g.fillCircle(cx, cy, r + 3);
  g.lineStyle(2.5, 0xf2cd74, 1);
  g.strokeCircle(cx, cy, r + 2);

  g.fillStyle(0x101c2b, 1);
  g.fillCircle(cx, cy, r - 4);
  g.lineStyle(1.5, 0x3b536e, 0.85);
  g.strokeCircle(cx, cy, r - 11);

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const inner = i % 3 === 0 ? r - 13 : r - 9;
    g.lineStyle(i % 3 === 0 ? 2 : 1, 0x8ea6bf, 0.8);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
    g.strokePath();
  }

  scene.add
    .text(cx, cy - r + 9, "N", {
      fontFamily,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f7dfa0",
    })
    .setOrigin(0.5)
    .setDepth(depth + 2);

  const drawNeedle = (bearingRad: number, len: number, color: number, outline: number) => {
    const tip = compassNeedleTip(bearingRad, len);
    const back = compassNeedleTip(bearingRad, -10);
    const tipX = cx + tip.x;
    const tipY = cy + tip.y;
    const backX = cx + back.x;
    const backY = cy + back.y;
    const perpX = -Math.sin(bearingRad) * 4.2;
    const perpY = Math.cos(bearingRad) * 4.2;

    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(cx + perpX, cy + perpY);
    g.lineTo(backX, backY);
    g.lineTo(cx - perpX, cy - perpY);
    g.closePath();
    g.fillPath();

    g.lineStyle(1.2, outline, 0.9);
    g.strokePath();
  };

  drawNeedle(cfg.needles.goldDeg, r - 11, 0xf5c842, 0x6b4d08);
  drawNeedle(cfg.needles.crimsonDeg, r - 10, 0xf24452, 0x6b1019);
  drawNeedle(cfg.needles.cyanDeg, r - 10, 0x36e6f5, 0x0b5866);

  g.fillStyle(0xf5d682, 1);
  g.fillCircle(cx, cy, 4.5);
  g.lineStyle(1.5, 0x452d0d, 1);
  g.strokeCircle(cx, cy, 4.5);

  g.fillStyle(0x0d1724, 0.84);
  g.fillRoundedRect(14, 114, 134, 22, isPixel ? 3 : 8);
  g.lineStyle(1.2, 0x6b5834, 0.85);
  g.strokeRoundedRect(14, 114, 134, 22, isPixel ? 3 : 8);

  const legendItems = [
    { x: 22, color: 0xf5c842, label: "TRD" },
    { x: 64, color: 0xf24452, label: "DNG" },
    { x: 108, color: 0x36e6f5, label: "RLC" },
  ];
  for (const item of legendItems) {
    g.fillStyle(item.color, 1);
    g.fillCircle(item.x, 125, 3.8);
    scene.add
      .text(item.x + 7, 125, item.label, {
        fontFamily,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#dce8f5",
      })
      .setOrigin(0, 0.5)
      .setDepth(depth + 2);
  }

  // 2. TOP-LEFT BESIDE WINDGLASS: HEARTS + ECHO ART BAR + GOLD
  const bx = 122;
  const by = 22;

  g.fillStyle(0x0d1724, 0.82);
  g.fillRoundedRect(bx, by, 232, 74, isPixel ? 4 : 10);
  g.lineStyle(1.8, isPixel ? 0x8f6b32 : 0xb38b46, 0.9);
  g.strokeRoundedRect(bx, by, 232, 74, isPixel ? 4 : 10);

  for (let i = 0; i < 5; i++) {
    const hx = bx + 20 + i * 24;
    const hy = by + 20;
    const filled = i < cfg.hearts;
    g.fillStyle(filled ? 0xe83b4c : 0x2b3647, 1);
    g.fillCircle(hx - 4, hy - 2, 5.2);
    g.fillCircle(hx + 4, hy - 2, 5.2);
    g.beginPath();
    g.moveTo(hx - 9, hy);
    g.lineTo(hx, hy + 10);
    g.lineTo(hx + 9, hy);
    g.closePath();
    g.fillPath();
    if (filled) {
      g.fillStyle(0xff9aa5, 0.85);
      g.fillCircle(hx - 5, hy - 4, 2);
    }
  }

  g.fillStyle(0xf5c842, 1);
  g.fillCircle(bx + 162, by + 20, 6);
  g.lineStyle(1.2, 0x73520e, 1);
  g.strokeCircle(bx + 162, by + 20, 6);
  scene.add
    .text(bx + 173, by + 20, String(cfg.gold) + "g", {
      fontFamily,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#fae18c",
    })
    .setOrigin(0, 0.5)
    .setDepth(depth + 2);

  const barX = bx + 12;
  const barY = by + 42;
  const barW = 208;
  const barH = 18;
  g.fillStyle(0x182536, 1);
  g.fillRoundedRect(barX, barY, barW, barH, isPixel ? 2 : 6);
  g.fillStyle(cfg.echoColor, 0.95);
  g.fillRoundedRect(barX + 2, barY + 2, Math.floor((barW - 4) * 0.86), barH - 4, isPixel ? 2 : 5);
  g.fillStyle(0xffffff, 0.35);
  g.fillRoundedRect(barX + 3, barY + 3, Math.floor((barW - 6) * 0.86), 4, 2);
  g.lineStyle(1.5, 0x526982, 0.9);
  g.strokeRoundedRect(barX, barY, barW, barH, isPixel ? 2 : 6);

  scene.add
    .text(barX + 8, barY + 9, "ECHO: " + cfg.echoName, {
      fontFamily,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f8fafc",
      stroke: "#09121c",
      strokeThickness: 2,
    })
    .setOrigin(0, 0.5)
    .setDepth(depth + 2);

  g.fillStyle(0x0d1724, 0.78);
  g.fillRoundedRect(496, 16, 288, 28, isPixel ? 3 : 12);
  g.lineStyle(1.2, 0x8f7344, 0.8);
  g.strokeRoundedRect(496, 16, 288, 28, isPixel ? 3 : 12);
  scene.add
    .text(640, 30, cfg.locationLabel, {
      fontFamily,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f2e5c6",
      letterSpacing: 1.2,
    })
    .setOrigin(0.5)
    .setDepth(depth + 2);

  // 3. TOP-RIGHT: ARMADA PENNANT HEAT INDICATOR
  const hx = 1094;
  const hy = 20;
  g.fillStyle(0x0d1724, 0.85);
  g.fillRoundedRect(hx, hy, 166, 54, isPixel ? 4 : 10);
  g.lineStyle(1.8, 0xa87c39, 0.9);
  g.strokeRoundedRect(hx, hy, 166, 54, isPixel ? 4 : 10);

  scene.add
    .text(hx + 14, hy + 27, "HEAT", {
      fontFamily,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f0cfa0",
      letterSpacing: 1,
    })
    .setOrigin(0, 0.5)
    .setDepth(depth + 2);

  for (let i = 0; i < 3; i++) {
    const px0 = hx + 72 + i * 30;
    const py0 = hy + 12;
    const lit = i < cfg.heatLevel;

    g.fillStyle(lit ? 0xe8c468 : 0x4b586b, 1);
    g.fillRect(px0, py0, 3, 30);

    g.fillStyle(lit ? 0xd9303e : 0x263142, 1);
    g.beginPath();
    g.moveTo(px0 + 3, py0 + 2);
    g.lineTo(px0 + 24, py0 + 7);
    g.lineTo(px0 + 18, py0 + 12);
    g.lineTo(px0 + 24, py0 + 17);
    g.lineTo(px0 + 3, py0 + 21);
    g.closePath();
    g.fillPath();

    g.lineStyle(1.2, lit ? 0xffd166 : 0x3f4c61, 1);
    g.strokePath();
  }

  if (cfg.hideTouchControls) return;

  // 4. BOTTOM-LEFT: FLOATING LANDSCAPE MOBILE JOYSTICK
  const jx = 122;
  const jy = 594;
  g.fillStyle(0x0b1521, 0.42);
  g.fillCircle(jx, jy, 64);
  g.lineStyle(2.5, 0xd9e8f5, 0.42);
  g.strokeCircle(jx, jy, 64);
  g.lineStyle(1.5, 0xd9e8f5, 0.22);
  g.strokeCircle(jx, jy, 38);

  const dirs = [
    [0, -50], [0, 50], [-50, 0], [50, 0],
  ];
  for (const dir of dirs) {
    const dx = dir[0] ?? 0;
    const dy = dir[1] ?? 0;
    g.fillStyle(0xe8f3ff, 0.45);
    g.fillCircle(jx + dx, jy + dy, 3);
  }

  g.fillStyle(0xf0e4c8, 0.78);
  g.fillCircle(jx + 14, jy - 10, 24);
  g.lineStyle(2.5, 0xffffff, 0.85);
  g.strokeCircle(jx + 14, jy - 10, 24);

  // 5. BOTTOM-RIGHT: 3 CRISP MOBILE ACTION BUTTONS
  const buttons = [
    {
      x: 1178,
      y: 598,
      r: 44,
      fill: 0x26384d,
      ring: 0xf2d179,
      label: cfg.mode === "sea" ? "CANNON" : "ATTACK",
      icon: cfg.mode === "sea" ? "●" : "⚔",
    },
    {
      x: 1068,
      y: 626,
      r: 34,
      fill: 0x1e3245,
      ring: 0x8cc9e8,
      label: "DASH",
      icon: "»",
    },
    {
      x: 1118,
      y: 512,
      r: 36,
      fill: 0x1b293b,
      ring: cfg.echoColor,
      label: cfg.echoName === "LOCKED" || cfg.echoName === "NO ECHO"
        ? "LOCK"
        : cfg.echoName.startsWith("CINDER")
          ? "CINDER"
          : cfg.echoName.startsWith("TIDE")
            ? "TIDE"
            : cfg.echoName.startsWith("ASH")
              ? "SHADOW"
              : (cfg.echoName.split(" ")[0] ?? cfg.echoName),
      icon: "✦",
    },
  ];

  for (const b of buttons) {
    g.fillStyle(0x060b12, 0.48);
    g.fillCircle(b.x + 2, b.y + 4, b.r + 2);
    g.fillStyle(b.fill, 0.84);
    g.fillCircle(b.x, b.y, b.r);
    g.lineStyle(3, b.ring, 0.95);
    g.strokeCircle(b.x, b.y, b.r);

    scene.add
      .text(b.x, b.y - 7, b.icon, {
        fontFamily,
        fontSize: b.r > 40 ? "22px" : "18px",
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(0.5)
      .setDepth(depth + 2);

    scene.add
      .text(b.x, b.y + 16, b.label, {
        fontFamily,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f2e8cf",
      })
      .setOrigin(0.5)
      .setDepth(depth + 2);
  }
}

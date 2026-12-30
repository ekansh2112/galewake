import Phaser from "phaser";
import { renderGalewakeHud, type HudConfig } from "../hud";

export const PX_FONT = "'Courier New', monospace";

export function drawPixelPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  depth = 1200,
  opts?: { bg?: number; border?: number; innerBorder?: number; alpha?: number }
) {
  const g = scene.add.graphics().setDepth(depth).setScrollFactor(0);
  const bg = opts?.bg ?? 0x0d1724;
  const border = opts?.border ?? 0xc49a45;
  const inner = opts?.innerBorder ?? 0x3b506b;
  const alpha = opts?.alpha ?? 0.94;

  // Drop shadow
  g.fillStyle(0x04080f, 0.6);
  g.fillRect(x + 5, y + 6, w, h);

  // Outer dark outline
  g.fillStyle(0x070d14, 1);
  g.fillRect(x - 3, y - 3, w + 6, h + 6);

  // Main fill
  g.fillStyle(bg, alpha);
  g.fillRect(x, y, w, h);

  // Crisp brass outer border + inner slate bevel
  g.lineStyle(3, border, 1);
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.lineStyle(1.5, inner, 0.85);
  g.strokeRect(x + 6, y + 6, w - 12, h - 12);

  // Corner brass rivets
  g.fillStyle(0xf5d682, 1);
  for (const rivet of [
    [x + 6, y + 6],
    [x + w - 10, y + 6],
    [x + 6, y + h - 10],
    [x + w - 10, y + h - 10],
  ]) {
    g.fillRect(rivet[0] ?? 0, rivet[1] ?? 0, 4, 4);
  }
  return g;
}

export function drawPixelButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  depth = 1220,
  opts?: { variant?: "gold" | "teal" | "slate" | "crimson"; sublabel?: string; fontSize?: string }
) {
  const variant = opts?.variant ?? "slate";
  const palette = {
    gold: { fill: 0xb88424, top: 0xf2c962, border: 0xffe49e, text: "#140d04", sub: "#2e1e08" },
    teal: { fill: 0x166d7d, top: 0x2bc7d9, border: 0x8ef7ff, text: "#ffffff", sub: "#d4fbff" },
    slate: { fill: 0x1b2b3e, top: 0x2d445e, border: 0x7e99b8, text: "#f2e8cf", sub: "#a7bed6" },
    crimson: { fill: 0x8f1d28, top: 0xd93848, border: 0xff8a95, text: "#ffffff", sub: "#ffd4d8" },
  }[variant];

  const g = scene.add.graphics().setDepth(depth).setScrollFactor(0);
  g.fillStyle(0x05090f, 0.55);
  g.fillRect(x + 3, y + 4, w, h);
  g.fillStyle(palette.fill, 1);
  g.fillRect(x, y, w, h);
  g.fillStyle(palette.top, 0.45);
  g.fillRect(x + 2, y + 2, w - 4, 6);
  g.lineStyle(2.5, palette.border, 1);
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);

  if (opts?.sublabel) {
    scene.add
      .text(x + w / 2, y + h / 2 - 9, label, {
        fontFamily: PX_FONT,
        fontSize: opts.fontSize ?? "20px",
        fontStyle: "bold",
        color: palette.text,
      })
      .setOrigin(0.5)
      .setDepth(depth + 2)
      .setScrollFactor(0);
    scene.add
      .text(x + w / 2, y + h / 2 + 14, opts.sublabel, {
        fontFamily: PX_FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: palette.sub,
      })
      .setOrigin(0.5)
      .setDepth(depth + 2)
      .setScrollFactor(0);
  } else {
    scene.add
      .text(x + w / 2, y + h / 2, label, {
        fontFamily: PX_FONT,
        fontSize: opts?.fontSize ?? "20px",
        fontStyle: "bold",
        color: palette.text,
      })
      .setOrigin(0.5)
      .setDepth(depth + 2)
      .setScrollFactor(0);
  }
}

export function drawBossHpBar(
  scene: Phaser.Scene,
  bossName: string,
  subtitle: string,
  hpPct: number,
  phaseLabel: string,
  depth = 1050
) {
  const bx = 408;
  const by = 70;
  const bw = 464;
  const bh = 52;

  const g = scene.add.graphics().setDepth(depth).setScrollFactor(0);
  g.fillStyle(0x09111c, 0.88);
  g.fillRect(bx, by, bw, bh);
  g.lineStyle(2, 0xd93848, 0.95);
  g.strokeRect(bx, by, bw, bh);

  scene.add
    .text(bx + 12, by + 14, bossName + " — " + subtitle, {
      fontFamily: PX_FONT,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#ffe4b8",
    })
    .setOrigin(0, 0.5)
    .setDepth(depth + 2)
    .setScrollFactor(0);

  scene.add
    .text(bx + bw - 12, by + 14, phaseLabel, {
      fontFamily: PX_FONT,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#ff7a85",
    })
    .setOrigin(1, 0.5)
    .setDepth(depth + 2)
    .setScrollFactor(0);

  const barX = bx + 12;
  const barY = by + 23;
  const barW = bw - 24;
  const barH = 13;
  g.fillStyle(0x21141c, 1);
  g.fillRect(barX, barY, barW, barH);
  g.fillStyle(0xd92b3a, 1);
  g.fillRect(barX + 2, barY + 2, Math.floor((barW - 4) * hpPct), barH - 4);
  g.fillStyle(0xff8a95, 0.45);
  g.fillRect(barX + 2, barY + 2, Math.floor((barW - 4) * hpPct), 3);
  g.lineStyle(1.5, 0x8f434a, 1);
  g.strokeRect(barX, barY, barW, barH);
}

export function drawDialogueChoiceBox(
  scene: Phaser.Scene,
  opts: {
    speaker: string;
    role: string;
    text: string;
    portraitKey: string;
    choiceA: { title: string; meta: string; variant?: "teal" | "gold" };
    choiceB: { title: string; meta: string; variant?: "crimson" | "gold" };
  }
) {
  const x = 196;
  const y = 492;
  const w = 888;
  const h = 204;
  drawPixelPanel(scene, x, y, w, h, 1200);

  // Portrait frame on left
  const pg = scene.add.graphics().setDepth(1210);
  pg.fillStyle(0x162233, 1);
  pg.fillRect(x + 18, y + 18, 92, 92);
  pg.lineStyle(2.5, 0xd4aa52, 1);
  pg.strokeRect(x + 18, y + 18, 92, 92);
  scene.add.image(x + 64, y + 64, opts.portraitKey).setScale(3).setDepth(1212);

  // Speaker badge
  scene.add
    .text(x + 128, y + 24, opts.speaker, {
      fontFamily: PX_FONT,
      fontSize: "18px",
      fontStyle: "bold",
      color: "#fae18c",
    })
    .setDepth(1215);
  scene.add
    .text(x + 128 + opts.speaker.length * 10 + 16, y + 27, "[" + opts.role + "]", {
      fontFamily: PX_FONT,
      fontSize: "16px",
      fontStyle: "bold",
      color: "#8eb8d9",
    })
    .setDepth(1215);

  // Wrapped dialogue quote
  scene.add
    .text(x + 128, y + 50, opts.text, {
      fontFamily: PX_FONT,
      fontSize: "18px",
      color: "#eef5fc",
      wordWrap: { width: w - 152 },
      lineSpacing: 5,
    })
    .setDepth(1215);

  // Two side-by-side branching choice buttons at bottom of dialogue panel
  const btnY = y + 128;
  const btnW = 412;
  const btnH = 58;
  drawPixelButton(scene, x + 22, btnY, btnW, btnH, opts.choiceA.title, 1220, {
    variant: opts.choiceA.variant ?? "teal",
    sublabel: opts.choiceA.meta,
    fontSize: "18px",
  });
  drawPixelButton(scene, x + 22 + btnW + 20, btnY, btnW, btnH, opts.choiceB.title, 1220, {
    variant: opts.choiceB.variant ?? "crimson",
    sublabel: opts.choiceB.meta,
    fontSize: "18px",
  });
}

export function renderStyleAPlayHud(
  scene: Phaser.Scene,
  cfg: Omit<HudConfig, "style"> & { showTopIcons?: boolean; dockPrompt?: string }
) {
  renderGalewakeHud(scene, { ...cfg, style: "pixel" });

  // Compact top-right [LOG] and [BUILD] icon buttons beside HEAT plate
  if (cfg.showTopIcons !== false) {
    drawPixelButton(scene, 956, 22, 60, 48, "LOG", 1010, { variant: "slate", fontSize: "16px" });
    drawPixelButton(scene, 1024, 22, 62, 48, "BUILD", 1010, { variant: "slate", fontSize: "16px" });
  }

  // Optional contextual [DOCK] action pill above the right touch buttons
  if (cfg.dockPrompt) {
    drawPixelButton(scene, 1034, 418, 214, 44, cfg.dockPrompt, 1015, {
      variant: "gold",
      fontSize: "16px",
    });
  }
}

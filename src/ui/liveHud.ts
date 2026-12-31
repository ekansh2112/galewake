import type { HeatPhase } from "../core/heatAndChoices";
import Phaser from "phaser";
import type { EchoArtId, WindglassReading } from "../core/types";
import type { JoystickVisual } from "../input/controls";
import { PX_FONT } from "../v7/pixelUi";
import { FONT } from "./fonts";
import { compassNeedleTip } from "./compassNeedle";
import { HUD_TOP, JOYSTICK, SAFE, TOUCH_BUTTONS } from "./layout";
import { runtime } from "../game/runtime";

export interface SeaHudModel {
  objectiveBanner: string;
  compassNeedleRad: number;
  compassCue: string;
  dockReady: boolean;
}

export interface LiveHudModel {
  mode: "sea" | "island" | "boss";
  locationLabel: string;
  hideTouch: boolean;
  interactPrompt: string | null;
  windglass: WindglassReading | null;
  echoCharge: number;
  echoName: string;
  echoColor: number;
  gold: number;
  hearts: number;
  maxHearts: number;
  heat: number;
  /** Searching or cooling: the lit Heat flags blink, like lost-sight wanted stars. */
  heatPhase?: HeatPhase;
  /** Gold on the captain's head (carries between islands and the sea). */
  bounty?: number;
  bountyTier?: number;
  dashReady: boolean;
  echoCooldown: number;
  joystick: JoystickVisual;
  showSwap: boolean;
  seaHud?: SeaHudModel | null;
}

export class LiveHud {
  private nodes: Phaser.GameObjects.GameObject[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  render(model: LiveHudModel): void {
    this.clear();
    const g = this.scene.add.graphics().setDepth(1000).setScrollFactor(0);
    this.nodes.push(g);

    if (model.mode === "sea") {
      this.drawCompass(g, model);
    }
    this.drawVitals(g, model);
    this.drawLocation(model);
    this.drawHeat(g, model);
    this.drawTopButtons();
    if (model.interactPrompt) {
      this.drawInteract(model.interactPrompt, Boolean(model.seaHud?.dockReady));
    }
    if (!model.hideTouch) {
      this.drawTouch(g, model);
    }
  }

  destroy(): void {
    this.clear();
  }

  hudTop(): number {
    return HUD_TOP;
  }

  private clear(): void {
    for (const node of this.nodes) {
      node.destroy();
    }
    this.nodes = [];
  }

  private addText(
    x: number,
    y: number,
    text: string,
    size: string,
    color: string,
    originX = 0.5,
    originY = 0.5,
    stroke?: string,
  ): Phaser.GameObjects.Text {
    const node = this.scene.add
      .text(x, y, text, {
        fontFamily: PX_FONT,
        fontSize: size,
        fontStyle: "bold",
        color,
        ...(stroke ? { stroke, strokeThickness: 2 } : {}),
      })
      .setOrigin(originX, originY)
      .setDepth(1022)
      .setScrollFactor(0);
    this.nodes.push(node);
    return node;
  }

  private drawCompass(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const cx = 66 + SAFE.side - 8;
    const cy = 64 + HUD_TOP - 8;
    const r = 44;
    g.fillStyle(0x060b12, 0.55);
    g.fillCircle(cx + 2, cy + 4, r + 4);
    g.fillStyle(0x8f6629, 1);
    g.fillCircle(cx, cy, r + 3);
    g.lineStyle(2.5, 0xf2cd74, 1);
    g.strokeCircle(cx, cy, r + 2);
    g.fillStyle(0x101c2b, 1);
    g.fillCircle(cx, cy, r - 4);
    this.addText(cx, cy - r + 10, "N", FONT.hud, "#fde047");

    const needleRad = model.seaHud?.compassNeedleRad ?? -Math.PI / 2;
    this.drawNeedle(g, cx, cy, needleRad, r - 12, 0xf5c842);
    g.fillStyle(0xf5d682, 1);
    g.fillCircle(cx, cy, 4.5);

    const cue = model.seaHud?.compassCue ?? "HOLD COURSE";
    g.fillStyle(0x0b1623, 0.92);
    g.fillRoundedRect(14 + SAFE.side - 8, 118 + HUD_TOP - 8, 156, 28, 3);
    this.addText(22 + SAFE.side - 8, 132 + HUD_TOP - 8, cue, FONT.body, "#fde047", 0, 0.5);
  }

  private drawNeedle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    bearingRad: number,
    len: number,
    color: number,
  ): void {
    const tip = compassNeedleTip(bearingRad, len);
    const back = compassNeedleTip(bearingRad, -12);
    const tipX = cx + tip.x;
    const tipY = cy + tip.y;
    const backX = cx + back.x;
    const backY = cy + back.y;
    const perpX = -Math.sin(bearingRad) * 6;
    const perpY = Math.cos(bearingRad) * 6;
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(cx + perpX, cy + perpY);
    g.lineTo(backX, backY);
    g.lineTo(cx - perpX, cy - perpY);
    g.closePath();
    g.fillPath();
  }

  private drawVitals(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const bx = 178;
    const by = HUD_TOP + 8;
    g.fillStyle(0x0b1623, 0.9);
    g.fillRoundedRect(bx, by, 248, 82, 4);
    g.lineStyle(1.8, 0x8f6b32, 0.9);
    g.strokeRoundedRect(bx, by, 248, 82, 4);
    const hearts = Math.min(10, model.maxHearts);
    for (let i = 0; i < hearts; i += 1) {
      const hx = bx + 18 + (i % 5) * 22;
      const hy = by + 20 + Math.floor(i / 5) * 12;
      const filled = i < model.hearts;
      g.fillStyle(filled ? 0xe83b4c : 0x2b3647, 1);
      g.fillCircle(hx - 3, hy - 1, 4.2);
      g.fillCircle(hx + 3, hy - 1, 4.2);
      g.beginPath();
      g.moveTo(hx - 7, hy);
      g.lineTo(hx, hy + 8);
      g.lineTo(hx + 7, hy);
      g.closePath();
      g.fillPath();
    }
    g.fillStyle(0xf5c842, 1);
    g.fillCircle(bx + 168, by + 22, 6);
    this.addText(bx + 180, by + 22, `${model.gold}g`, FONT.body, "#fde047", 0, 0.5);

    const barX = bx + 12;
    const barY = by + 48;
    const barW = 224;
    const barH = 22;
    g.fillStyle(0x182536, 1);
    g.fillRoundedRect(barX, barY, barW, barH, 2);
    g.fillStyle(model.echoColor, 0.95);
    g.fillRoundedRect(
      barX + 2,
      barY + 2,
      Math.floor((barW - 4) * Math.max(0.04, model.echoCharge)),
      barH - 4,
      2,
    );
    this.addText(barX + 8, barY + 11, `ECHO: ${model.echoName}`, FONT.hud, "#f8fafc", 0, 0.5, "#09121c");
  }

  private drawLocation(model: LiveHudModel): void {
    const g = this.scene.add.graphics().setDepth(1008).setScrollFactor(0);
    const banner = model.seaHud?.objectiveBanner ?? model.locationLabel;
    g.fillStyle(0x0b1623, 0.92);
    g.fillRoundedRect(440, HUD_TOP, 492, 42, 3);
    g.lineStyle(1.4, model.seaHud?.dockReady ? 0xf5c842 : 0x8f7344, 0.95);
    g.strokeRoundedRect(440, HUD_TOP, 492, 42, 3);
    this.nodes.push(g);
    this.addText(686, HUD_TOP + 21, banner, FONT.body, model.seaHud?.dockReady ? "#fde047" : "#f8fafc");
  }

  private drawHeat(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const hx = 1094;
    const hy = HUD_TOP;
    g.fillStyle(0x0b1623, 0.9);
    g.fillRoundedRect(hx, hy, 166, 54, 4);
    g.lineStyle(1.8, 0xa87c39, 0.9);
    g.strokeRoundedRect(hx, hy, 166, 54, 4);
    this.addText(hx + 14, hy + 27, "HEAT", FONT.hud, "#fde047", 0, 0.5);
    for (let i = 0; i < 3; i += 1) {
      const px0 = hx + 72 + i * 30;
      const py0 = hy + 12;
      const blinking = model.heatPhase === "search" || model.heatPhase === "cooling";
      const dim = blinking && Math.floor(this.scene.time.now / (model.heatPhase === "search" ? 260 : 520)) % 2 === 1;
      const lit = i < model.heat && !dim;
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
    }
    this.drawBounty(g, model);
  }

  /** A wanted-poster tag under the Heat flags: the bounty that follows the captain everywhere. */
  private drawBounty(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const bounty = model.bounty ?? 0;
    const tier = model.bountyTier ?? 0;
    const x = 1094;
    const y = HUD_TOP + 60;
    const colors = [0x4b586b, 0xd99b58, 0xff7a2e, 0xd9303e];
    g.fillStyle(bounty > 0 ? 0x2a1a10 : 0x0b1623, 0.92);
    g.fillRoundedRect(x, y, 166, 30, 4);
    g.lineStyle(1.8, colors[tier] ?? 0x4b586b, 1);
    g.strokeRoundedRect(x, y, 166, 30, 4);
    const label = bounty > 0 ? `WANTED ${bounty}g` : "NO BOUNTY";
    this.addText(x + 83, y + 15, label, FONT.hud, bounty > 0 ? (tier >= 2 ? "#ff8a95" : "#fde047") : "#94a3b8");
  }

  private drawTopButtons(): void {
    this.drawChip(948, HUD_TOP, 64, 50, "LOG");
    this.drawChip(1020, HUD_TOP, 66, 50, "BUILD");
  }

  private drawChip(x: number, y: number, w: number, h: number, label: string): void {
    const g = this.scene.add.graphics().setDepth(1010).setScrollFactor(0);
    g.fillStyle(0x1b2b3e, 1);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, 0x7e99b8, 1);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    this.nodes.push(g);
    this.addText(x + w / 2, y + h / 2, label, FONT.hud, "#f8fafc");
  }

  private drawInteract(label: string, dockReady: boolean): void {
    const g = this.scene.add.graphics().setDepth(1015).setScrollFactor(0);
    const x = TOUCH_BUTTONS.interact.x;
    const y = TOUCH_BUTTONS.interact.y;
    const radius = dockReady ? TOUCH_BUTTONS.interact.r + 4 : TOUCH_BUTTONS.interact.r;
    if (dockReady) {
      g.fillStyle(0xf5c842, 0.28);
      g.fillCircle(x, y, radius + 10);
    }
    g.fillStyle(dockReady ? 0xf0c14a : 0xb88424, 1);
    g.fillCircle(x, y, radius);
    g.lineStyle(4, 0xffe49e, 1);
    g.strokeCircle(x, y, radius);
    this.nodes.push(g);
    this.addText(x, y - 58, label, FONT.hud, "#fde047", 0.5, 0.5, "#09121c");
    this.addText(x, y, interactAction(label), FONT.button, "#140d04");
  }

  private drawTouch(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const stick = model.joystick;
    g.fillStyle(0x0b1521, stick.active ? 0.72 : 0.5);
    g.fillCircle(stick.baseX, stick.baseY, JOYSTICK.ring);
    g.lineStyle(4, stick.active ? 0xfde047 : 0xd9e8f5, stick.active ? 1 : 0.7);
    g.strokeCircle(stick.baseX, stick.baseY, JOYSTICK.ring);
    g.lineStyle(2, 0xe8f3ff, stick.active ? 0.7 : 0.35);
    g.strokeCircle(stick.baseX, stick.baseY, JOYSTICK.ring - 14);
    const ticks = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ] as const;
    for (const [tx, ty] of ticks) {
      g.fillStyle(stick.active ? 0xfde047 : 0xe8f3ff, 0.9);
      g.fillCircle(stick.baseX + tx * (JOYSTICK.ring - 8), stick.baseY + ty * (JOYSTICK.ring - 8), 3.4);
    }

    g.fillStyle(0x060b12, 0.45);
    g.fillCircle(stick.knobX + 2, stick.knobY + 3, JOYSTICK.knobRadius + 1);
    g.fillStyle(stick.active ? 0xfff3b0 : 0xf0e4c8, 1);
    g.fillCircle(stick.knobX, stick.knobY, JOYSTICK.knobRadius);
    g.lineStyle(3, stick.active ? 0xffffff : 0xf8f1dc, 1);
    g.strokeCircle(stick.knobX, stick.knobY, JOYSTICK.knobRadius);

    const attackLabel = model.mode === "sea" ? "CANNON" : "ATTACK";
    this.drawRoundButton(g, TOUCH_BUTTONS.attack.x, TOUCH_BUTTONS.attack.y, 46, 0x26384d, 0xf2d179, attackLabel);
    this.drawRoundButton(
      g,
      TOUCH_BUTTONS.dash.x,
      TOUCH_BUTTONS.dash.y,
      36,
      0x1e3245,
      0x8cc9e8,
      model.dashReady ? "DASH" : "WAIT",
    );
    const echoLocked = model.echoName === "LOCKED" || model.echoName === "NO ECHO";
    const echoShort = echoLocked
      ? "LOCK"
      : model.echoName.startsWith("CINDER")
        ? "CINDER"
        : model.echoName.startsWith("TIDE")
          ? "TIDE"
          : model.echoName.startsWith("ASH")
            ? "SHADOW"
            : "TEMPEST";
    this.drawRoundButton(
      g,
      TOUCH_BUTTONS.echo.x,
      TOUCH_BUTTONS.echo.y,
      38,
      echoLocked ? 0x15202c : 0x1b293b,
      echoLocked ? 0x64748b : model.echoColor,
      echoShort,
    );
    this.drawCooldownRing(g, TOUCH_BUTTONS.echo.x, TOUCH_BUTTONS.echo.y, 44, model.echoCooldown);

    if (model.showSwap) {
      this.drawRoundButton(g, TOUCH_BUTTONS.swap.x, TOUCH_BUTTONS.swap.y, 30, 0x1b293b, 0xf2e8cf, "SWAP");
    }
  }

  private drawRoundButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    fill: number,
    ring: number,
    label: string,
  ): void {
    g.fillStyle(0x060b12, 0.48);
    g.fillCircle(x + 2, y + 4, r + 2);
    g.fillStyle(fill, 0.84);
    g.fillCircle(x, y, r);
    g.lineStyle(3, ring, 0.95);
    g.strokeCircle(x, y, r);
    this.addText(x, y, label, FONT.badge, "#f8fafc");
  }

  private drawCooldownRing(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    remaining: number,
  ): void {
    const left = Math.max(0, Math.min(1, remaining));
    g.lineStyle(4, 0x1b2430, 0.7);
    g.strokeCircle(x, y, r);
    if (left <= 0.02) {
      g.lineStyle(4, 0x8ef7ff, 0.95);
      g.strokeCircle(x, y, r);
      return;
    }
    g.lineStyle(5, 0xf5c842, 0.95);
    g.beginPath();
    g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left), false);
    g.strokePath();
  }
}

function interactAction(label: string): string {
  if (label.startsWith("DOCK") || label.includes("tap DOCK")) return "DOCK";
  if (label.includes("SET SAIL")) return "SAIL";
  if (label.startsWith("TALK")) return "TALK";
  if (label.includes("LOOT")) return "LOOT";
  if (label.includes("BOSS")) return "BOSS";
  return "USE";
}

export function echoChargeRatio(artId: EchoArtId | null, charge: number, maxCharge: number): number {
  if (!artId) return 0;
  return Math.max(0, Math.min(1, charge / maxCharge));
}

export function echoCooldownRatio(artId: EchoArtId | null, remainingMs: number, cooldownMs: number): number {
  if (!artId || cooldownMs <= 0) return 0;
  return Math.max(0, Math.min(1, remainingMs / cooldownMs));
}

export function socketsShowSwap(): boolean {
  return Boolean(runtime.session?.snapshot.echo.sockets[1]);
}

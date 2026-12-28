import Phaser from "phaser";
import type { EchoArtId, WindglassReading } from "../core/types";
import { PX_FONT } from "../v7/pixelUi";
import { runtime } from "../game/runtime";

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
  dashReady: boolean;
}

export class LiveHud {
  private nodes: Phaser.GameObjects.GameObject[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  render(model: LiveHudModel): void {
    this.clear();
    const g = this.scene.add.graphics().setDepth(1000).setScrollFactor(0);
    this.nodes.push(g);

    this.drawWindglass(g, model);
    this.drawVitals(g, model);
    this.drawLocation(model);
    this.drawHeat(g, model);
    this.drawTopButtons();
    if (model.interactPrompt) {
      this.drawInteract(model.interactPrompt);
    }
    if (!model.hideTouch) {
      this.drawTouch(g, model);
    }
  }

  destroy(): void {
    this.clear();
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
        ...(stroke
          ? { stroke, strokeThickness: 2 }
          : {}),
      })
      .setOrigin(originX, originY)
      .setDepth(1022)
      .setScrollFactor(0);
    this.nodes.push(node);
    return node;
  }

  private drawWindglass(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const cx = 66;
    const cy = 64;
    const r = 44;
    g.fillStyle(0x060b12, 0.55);
    g.fillCircle(cx + 2, cy + 4, r + 4);
    g.fillStyle(0x8f6629, 1);
    g.fillCircle(cx, cy, r + 3);
    g.lineStyle(2.5, 0xf2cd74, 1);
    g.strokeCircle(cx, cy, r + 2);
    g.fillStyle(0x101c2b, 1);
    g.fillCircle(cx, cy, r - 4);
    this.addText(cx, cy - r + 9, "N", "11px", "#f7dfa0");

    const reading = model.windglass;
    const goldDeg = reading ? Phaser.Math.RadToDeg(reading.gold.bearingRad + reading.gold.wobbleRad) : 20;
    const crimsonDeg = reading
      ? Phaser.Math.RadToDeg(reading.crimson.bearingRad + reading.crimson.wobbleRad)
      : 80;
    const cyanDeg = reading ? Phaser.Math.RadToDeg(reading.cyan.bearingRad + reading.cyan.wobbleRad) : 140;
    this.drawNeedle(g, cx, cy, goldDeg, r - 11, 0xf5c842);
    this.drawNeedle(g, cx, cy, crimsonDeg, r - 10, 0xf24452);
    this.drawNeedle(g, cx, cy, cyanDeg, r - 10, 0x36e6f5);
    g.fillStyle(0xf5d682, 1);
    g.fillCircle(cx, cy, 4.5);

    g.fillStyle(0x0d1724, 0.84);
    g.fillRoundedRect(14, 114, 134, 22, 3);
    const legend = [
      { x: 22, color: 0xf5c842, label: "TRD" },
      { x: 64, color: 0xf24452, label: "DNG" },
      { x: 108, color: 0x36e6f5, label: "RLC" },
    ];
    for (const item of legend) {
      g.fillStyle(item.color, 1);
      g.fillCircle(item.x, 125, 3.8);
      this.addText(item.x + 7, 125, item.label, "10px", "#dce8f5", 0, 0.5);
    }
  }

  private drawNeedle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    deg: number,
    len: number,
    color: number,
  ): void {
    const rad = Phaser.Math.DegToRad(deg - 90);
    const tipX = cx + Math.cos(rad) * len;
    const tipY = cy + Math.sin(rad) * len;
    const backX = cx - Math.cos(rad) * 10;
    const backY = cy - Math.sin(rad) * 10;
    const perpX = -Math.sin(rad) * 4.2;
    const perpY = Math.cos(rad) * 4.2;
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
    const bx = 122;
    const by = 22;
    g.fillStyle(0x0d1724, 0.82);
    g.fillRoundedRect(bx, by, 232, 74, 4);
    g.lineStyle(1.8, 0x8f6b32, 0.9);
    g.strokeRoundedRect(bx, by, 232, 74, 4);
    const hearts = Math.min(10, model.maxHearts);
    for (let i = 0; i < hearts; i += 1) {
      const hx = bx + 18 + (i % 5) * 22;
      const hy = by + 18 + Math.floor(i / 5) * 12;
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
    g.fillCircle(bx + 162, by + 20, 6);
    this.addText(bx + 173, by + 20, `${model.gold}g`, "14px", "#fae18c", 0, 0.5);

    const barX = bx + 12;
    const barY = by + 42;
    const barW = 208;
    const barH = 18;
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
    this.addText(barX + 8, barY + 9, `ECHO: ${model.echoName}`, "10px", "#f8fafc", 0, 0.5, "#09121c");
  }

  private drawLocation(model: LiveHudModel): void {
    const g = this.scene.add.graphics().setDepth(1008).setScrollFactor(0);
    g.fillStyle(0x0d1724, 0.82);
    g.fillRoundedRect(430, 16, 420, 28, 3);
    g.lineStyle(1.2, 0x8f7344, 0.8);
    g.strokeRoundedRect(430, 16, 420, 28, 3);
    this.nodes.push(g);
    this.addText(640, 30, model.locationLabel, "12px", "#f2e5c6");
  }

  private drawHeat(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const hx = 1094;
    const hy = 20;
    g.fillStyle(0x0d1724, 0.85);
    g.fillRoundedRect(hx, hy, 166, 54, 4);
    g.lineStyle(1.8, 0xa87c39, 0.9);
    g.strokeRoundedRect(hx, hy, 166, 54, 4);
    this.addText(hx + 14, hy + 27, "HEAT", "13px", "#f0cfa0", 0, 0.5);
    for (let i = 0; i < 3; i += 1) {
      const px0 = hx + 72 + i * 30;
      const py0 = hy + 12;
      const lit = i < model.heat;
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
  }

  private drawTopButtons(): void {
    this.drawChip(956, 22, 60, 48, "LOG");
    this.drawChip(1024, 22, 62, 48, "BUILD");
  }

  private drawChip(x: number, y: number, w: number, h: number, label: string): void {
    const g = this.scene.add.graphics().setDepth(1010).setScrollFactor(0);
    g.fillStyle(0x1b2b3e, 1);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, 0x7e99b8, 1);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    this.nodes.push(g);
    this.addText(x + w / 2, y + h / 2, label, "12px", "#f2e8cf");
  }

  private drawInteract(label: string): void {
    const g = this.scene.add.graphics().setDepth(1015).setScrollFactor(0);
    g.fillStyle(0xb88424, 1);
    g.fillRect(1034, 418, 214, 44);
    g.lineStyle(2.5, 0xffe49e, 1);
    g.strokeRect(1035, 419, 212, 42);
    this.nodes.push(g);
    this.addText(1141, 440, label, "13px", "#140d04");
  }

  private drawTouch(g: Phaser.GameObjects.Graphics, model: LiveHudModel): void {
    const jx = 122;
    const jy = 594;
    g.fillStyle(0x0b1521, 0.42);
    g.fillCircle(jx, jy, 64);
    g.lineStyle(2.5, 0xd9e8f5, 0.42);
    g.strokeCircle(jx, jy, 64);
    g.fillStyle(0xf0e4c8, 0.78);
    g.fillCircle(jx, jy, 24);

    const attackLabel = model.mode === "sea" ? "CANNON" : "ATTACK";
    this.drawRoundButton(g, 1178, 598, 44, 0x26384d, 0xf2d179, attackLabel);
    this.drawRoundButton(g, 1068, 626, 34, 0x1e3245, 0x8cc9e8, model.dashReady ? "DASH" : "WAIT");
    const echoShort = model.echoName.startsWith("CINDER")
      ? "CINDER"
      : model.echoName.startsWith("TIDE")
        ? "TIDE"
        : model.echoName.startsWith("ASH")
          ? "SHADOW"
          : "TEMPEST";
    this.drawRoundButton(g, 1118, 512, 36, 0x1b293b, model.echoColor, echoShort);

    const sockets = runtime.session?.snapshot.echo.sockets;
    if (sockets?.[1]) {
      this.addText(1168, 478, "SWAP", "10px", "#f2e8cf");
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
    this.addText(x, y, label, "10px", "#f2e8cf");
  }
}

export function echoChargeRatio(artId: EchoArtId | null, charge: number, maxCharge: number): number {
  if (!artId) return 0;
  return Math.max(0, Math.min(1, charge / maxCharge));
}

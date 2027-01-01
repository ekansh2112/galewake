import Phaser from "phaser";
import { dockPoint, getBoss, getIsland } from "../core/worldData";
import type { BossId, IslandId } from "../core/types";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { FOOT_DASH_SPEED, FOOT_WALK_SPEED } from "../input/stickMath";
import { MINION_SPEED, bossMoveSpeed, frameDeltaMs, stepFootVelocity } from "../input/movement";
import { LiveHud, echoChargeRatio, echoCooldownRatio, socketsShowSwap } from "../ui/liveHud";
import { FONT } from "../ui/fonts";
import { HUD_UI } from "../ui/layout";
import { OverlayLayer } from "../ui/overlays";
import { PX_FONT, drawBossHpBar } from "../v7/pixelUi";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";
import { BossArena } from "./bossArena";

type TelegraphKind = "cone" | "radial" | "ring" | "lane" | "crosshair" | "dash";

interface Telegraph {
  kind: TelegraphKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  width: number;
  until: number;
  damage: number;
  knockback: number;
}

interface Minion {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
}

const BOSS_SPRITE: Record<BossId, string> = {
  "harbor-reeve": "boss_harbor_reeve",
  "kiln-colossus": "boss_kiln_colossus",
  bellwarden: "boss_bellwarden",
  "glass-tide-maw": "boss_glass_tide_maw",
  "mire-cantor": "boss_mire_cantor",
  "admiral-veyra": "boss_admiral_veyra",
};

const ARENA: Record<
  IslandId,
  { bg: number; floor: number; border: number; grid: number }
> = {
  "lantern-quay": { bg: 0x166482, floor: 0x9aa4b0, border: 0x4f5a69, grid: 0x6f7b8a },
  "cinder-shoals": { bg: 0x24141c, floor: 0x3d3545, border: 0xff6a22, grid: 0x5a4a58 },
  bellmarket: { bg: 0x1d4a3a, floor: 0xb7a27a, border: 0xd4aa52, grid: 0x8a7654 },
  glassreef: { bg: 0x0e3142, floor: 0x7ad7e0, border: 0x2ce6ff, grid: 0x4aa8b8 },
  "mirelight-mangrove": { bg: 0x102018, floor: 0x2f4a38, border: 0x52ff9a, grid: 0x3d5a40 },
  "iron-spire": { bg: 0x140c12, floor: 0x2a2430, border: 0xd93848, grid: 0x4a3040 },
};

export class BossScene extends Phaser.Scene {
  private bossId: BossId = "harbor-reeve";
  private islandId: IslandId = "lantern-quay";
  private controls!: GameControls;
  private hud!: LiveHud;
  private overlays!: OverlayLayer;
  private player!: Phaser.GameObjects.Image;
  private boss!: Phaser.GameObjects.Image;
  private telegraphGfx!: Phaser.GameObjects.Graphics;
  private hpNodes: Phaser.GameObjects.GameObject[] = [];
  private telegraphs: Telegraph[] = [];
  private minions: Minion[] = [];
  private clones: Phaser.GameObjects.Image[] = [];
  private attackCd = 0;
  private swingMs = 0;
  private slashFx: Phaser.GameObjects.Image | null = null;
  private lastDamage = 0;
  private dashMs = 0;
  private dashCd = 0;
  private bossAttackCd = 900;
  private hitStop = 0;
  private facing: "down" | "up" | "left" | "right" = "down";
  private walkStep = 0;
  private footVx = 0;
  private footVy = 0;
  private queuedAttack = false;
  private defeated = false;
  private queuedDash = false;
  private queuedEcho = false;
  private telegraphActive = false;
  private fissures: Array<{ x: number; y: number; until: number }> = [];
  private arena!: BossArena;
  /** The boss bar is redrawn only when what it shows changes. */
  private hpKey = "";

  constructor() {
    super("boss");
  }

  create(): void {
    this.bossId = runtime.pendingBoss ?? "harbor-reeve";
    this.islandId = runtime.pendingIsland ?? getBoss(this.bossId).islandId;
    runtime.sceneKey = "boss";
    runtime.overlay = "none";
    runtime.requireSession().setMode("foot");
    soundEngine.playMusic("boss");
    soundEngine.setIntensity(2);

    const palette = ARENA[this.islandId];
    this.cameras.main.setBackgroundColor(palette.bg);
    // A raised 2.5D arena that changes as the fight goes on (see bossArena.ts).
    this.arena = new BossArena(this, this.islandId, palette.border);
    if (this.islandId === "iron-spire") {
      this.add.image(220, 150, "px_armada_banner").setScale(2.4).setDepth(8);
      this.add.image(1060, 150, "px_armada_banner").setScale(2.4).setDepth(8);
    }

    this.player = this.add.image(360, 380, "px_captain_down_0").setScale(4.4).setDepth(40);
    this.defeated = false;
    this.footVx = 0;
    this.footVy = 0;
    this.boss = this.add.image(820, 340, BOSS_SPRITE[this.bossId]).setScale(3.8).setDepth(36);
    this.telegraphGfx = this.add.graphics().setDepth(25);
    this.controls = new GameControls(this);
    this.hud = new LiveHud(this);
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();
  }

  update(_time: number, delta: number): void {
    const session = runtime.requireSession();
    const dt = frameDeltaMs(delta);
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.drawTelegraphs();
      this.renderHud();
      return;
    }
    session.tick(dt);
    // The Armada is watching a boss fight: Heat holds instead of cooling.
    session.noteHeatSight(true);
    this.controls.hideTouch = runtime.overlay !== "none";
    this.controls.showSwap = socketsShowSwap();
    this.controls.showInteract = false;
    this.controls.update(dt);
    const input = this.controls.poll();
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.swingMs = Math.max(0, this.swingMs - dt);
    if (this.slashFx) {
      this.slashFx.setAlpha(Math.max(0, this.swingMs / 280));
      if (this.swingMs <= 0) {
        this.slashFx.destroy();
        this.slashFx = null;
      }
    }
    this.dashMs = Math.max(0, this.dashMs - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.bossAttackCd = Math.max(0, this.bossAttackCd - dt);

    if (runtime.overlay === "none" && !this.defeated) {
      if (input.log) runtime.overlay = "log";
      if (input.build) runtime.overlay = "build";
      this.walk(input.axisX, input.axisY, dt);
      if (input.dash || this.queuedDash) this.tryDash();
      if (input.attack || this.queuedAttack) this.slash();
      if (input.echo || this.queuedEcho) this.fireEcho();
      if (input.swap) session.swapEchoSockets();
      this.separateFromBoss();
    }
    this.queuedAttack = false;
    this.queuedDash = false;
    this.queuedEcho = false;

    this.updateBoss(dt);
    this.separateFromBoss();
    this.resolveTelegraphs();
    this.updateMinions(dt);
    this.updateFissures();
    this.arena.update(this.time.now, this.player, this.boss, session.snapshot.bosses[this.bossId].phaseIndex);
    this.drawTelegraphs();
    this.checkDefeat();
    const runtimeBoss = session.snapshot.bosses[this.bossId];
    if (runtimeBoss.defeated && runtime.overlay !== "claimed" && runtime.overlay !== "ending") {
      this.onVictory();
    }
    this.renderHud();
    this.overlays.refresh();
    runtime.publishInspection(this.inspect());
  }

  private walk(axisX: number, axisY: number, dt: number): void {
    const top = this.dashMs > 0 ? FOOT_DASH_SPEED : FOOT_WALK_SPEED;
    const vel = stepFootVelocity(this.footVx, this.footVy, axisX * top, axisY * top, dt);
    this.footVx = vel.vx;
    this.footVy = vel.vy;
    const b = this.arena.bounds();
    const nx = Phaser.Math.Clamp(this.player.x + vel.vx * (dt / 1000), b.minX, b.maxX);
    const ny = Phaser.Math.Clamp(this.player.y + vel.vy * (dt / 1000), b.minY, b.maxY);
    this.player.setPosition(nx, ny);
    const moving = axisX !== 0 || axisY !== 0;
    if (moving) {
      this.walkStep = (this.walkStep + dt / 90) % 2;
      if (Math.abs(axisX) >= Math.abs(axisY)) this.facing = axisX >= 0 ? "right" : "left";
      else this.facing = axisY >= 0 ? "down" : "up";
    }
    const step = Math.floor(this.walkStep) % 2;
    const frame =
      this.facing === "up" ? `px_captain_up_${step}` : this.facing === "down" ? `px_captain_down_${step}` : `px_captain_side_${step}`;
    this.player.setTexture(frame);
    this.player.setFlipX(this.facing === "left");
    this.player.setAlpha(this.dashMs > 0 ? 0.55 : 1);
  }

  private separateFromBoss(): void {
    const minDist = 78;
    const dx = this.player.x - this.boss.x;
    const dy = this.player.y - this.boss.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= minDist) return;
    const nx = dist < 0.001 ? 1 : dx / dist;
    const ny = dist < 0.001 ? 0 : dy / dist;
    const push = minDist - dist;
    const b = this.arena.bounds();
    this.player.setPosition(
      Phaser.Math.Clamp(this.player.x + nx * push * 0.7, b.minX, b.maxX),
      Phaser.Math.Clamp(this.player.y + ny * push * 0.7, b.minY, b.maxY),
    );
    const bb = this.arena.bossBounds();
    this.boss.setPosition(
      Phaser.Math.Clamp(this.boss.x - nx * push * 0.3, bb.minX, bb.maxX),
      Phaser.Math.Clamp(this.boss.y - ny * push * 0.3, bb.minY, bb.maxY),
    );
  }

  private tryDash(): void {
    if (this.dashCd > 0) return;
    this.dashMs = 240;
    this.dashCd = 820;
    runtime.requireSession().grantInvulnerability(300);
    const dirX = this.facing === "left" ? -1 : this.facing === "right" ? 1 : 0;
    const dirY = this.facing === "up" ? -1 : this.facing === "down" ? 1 : 0;
    const b = this.arena.bounds();
    this.player.setPosition(
      Phaser.Math.Clamp(this.player.x + dirX * 58, b.minX, b.maxX),
      Phaser.Math.Clamp(this.player.y + dirY * 58, b.minY, b.maxY),
    );
    soundEngine.sfx("dash");
  }

  private slash(): void {
    if (this.attackCd > 0) return;
    this.attackCd = 260;
    this.swingMs = 280;
    soundEngine.sfx("slash");
    const faceX = this.facing === "left" ? -1 : this.facing === "right" ? 1 : 0;
    const faceY = this.facing === "up" ? -1 : this.facing === "down" ? 1 : 0;
    if (this.slashFx) this.slashFx.destroy();
    this.slashFx = this.add
      .image(this.player.x + faceX * 30, this.player.y + faceY * 18, "px_slash_arc")
      .setScale(4.4)
      .setDepth(48);
    this.slashFx.setFlipX(this.facing === "left");
    const session = runtime.requireSession();
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, this.boss.x, this.boss.y) < 92) {
      const result = session.strikeBoss(this.bossId);
      this.lastDamage = result.hit.damage;
      this.floatDamage(this.boss.x, this.boss.y - 50, result.hit.damage, result.hit.crit);
      this.hitStop = 50;
      this.cameras.main.shake(70, 0.004);
      this.boss.x += this.facing === "left" ? -10 : 10;
      this.boss.setTint(0xffffff);
      this.time.delayedCall(80, () => this.boss.clearTint());
      soundEngine.sfx("hit");
    }
    for (const minion of this.minions) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, minion.x, minion.y) < 50) {
        minion.hp -= session.derivedStats().cutlassDamage;
      }
    }
    this.minions = this.minions.filter((minion) => {
      if (minion.hp > 0) return true;
      minion.sprite.destroy();
      return false;
    });
  }

  private fireEcho(): void {
    const session = runtime.requireSession();
    const artId = session.snapshot.echo.sockets[0];
    if (!artId || !session.canFireEcho(artId)) return;
    const effect = session.tryFireEchoArt(artId);
    if (!effect) return;
    soundEngine.sfx(artId === "cinderwake" ? "cinder" : artId === "tidebreaker" ? "tide" : artId === "ash-shadow" ? "shadow" : "tempest");
    if (artId === "ash-shadow") session.grantInvulnerability(effect.durationMs);
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, this.boss.x, this.boss.y) < effect.radius + 40) {
      session.strikeBossDamage(this.bossId, effect.damage);
      this.floatDamage(this.boss.x, this.boss.y - 54, effect.damage, false);
    }
  }

  private updateBoss(dt: number): void {
    const session = runtime.requireSession();
    const boss = getBoss(this.bossId);
    const runtimeBoss = session.snapshot.bosses[this.bossId];
    if (runtimeBoss.defeated) return;
    const phase = runtimeBoss.phaseIndex;
    const speed = bossMoveSpeed(phase, boss.maxHp);
    const ang = Math.atan2(this.player.y - this.boss.y, this.player.x - this.boss.x);
    this.boss.x += Math.cos(ang) * speed * (dt / 1000);
    this.boss.y += Math.sin(ang) * speed * (dt / 1000);
    const bb = this.arena.bossBounds();
    this.boss.x = Phaser.Math.Clamp(this.boss.x, bb.minX, bb.maxX);
    this.boss.y = Phaser.Math.Clamp(this.boss.y, bb.minY, bb.maxY);

    if (this.bossAttackCd <= 0 && this.telegraphs.length === 0) {
      this.beginAttack(phase);
    }
  }

  private beginAttack(phase: number): void {
    const boss = getBoss(this.bossId);
    const pattern = boss.attacks[Math.min(phase, boss.attacks.length - 1)] ?? boss.attacks[0]!;
    const now = this.time.now;
    soundEngine.sfx("telegraph");
    this.telegraphActive = true;
    const base: Telegraph = {
      kind: "cone",
      x: this.boss.x,
      y: this.boss.y,
      angle: Math.atan2(this.player.y - this.boss.y, this.player.x - this.boss.x),
      radius: pattern.range + 40,
      width: 70,
      until: now + pattern.telegraphMs,
      // Heavy attacks in the boss data (20+ damage) cost two hearts; the rest cost one.
      damage: pattern.damage >= 20 ? 2 : 1,
      knockback: pattern.knockback,
    };

    if (this.bossId === "harbor-reeve") {
      this.telegraphs.push({ ...base, kind: "cone" });
      this.telegraphs.push({
        ...base,
        kind: "radial",
        radius: 78,
        until: now + pattern.telegraphMs + 180,
      });
      if (phase >= 1) {
        this.spawnMinion(this.boss.x - 80, this.boss.y + 40);
        this.telegraphs.push({ ...base, kind: "dash", until: now + pattern.telegraphMs + 200, radius: 180 });
      }
    } else if (this.bossId === "kiln-colossus") {
      this.telegraphs.push({ ...base, kind: "radial", radius: 120 + phase * 20 });
      if (phase >= 1) {
        this.fissures.push({ x: this.player.x, y: this.player.y, until: now + 1800 });
        this.telegraphs.push({ ...base, kind: "radial", radius: 170, until: now + pattern.telegraphMs + 280 });
        this.telegraphs.push({ ...base, kind: "radial", radius: 220, until: now + pattern.telegraphMs + 520 });
      }
    } else if (this.bossId === "bellwarden") {
      this.telegraphs.push({ ...base, kind: "ring", radius: 90 + phase * 30, width: 28 });
      if (phase >= 1) {
        this.telegraphs.push({ ...base, kind: "radial", radius: 80, until: now + pattern.telegraphMs + 240 });
        this.spawnMinion(300, 480);
      }
    } else if (this.bossId === "glass-tide-maw") {
      this.telegraphs.push({ ...base, kind: "lane", width: 70, radius: 420 });
      if (phase >= 1) {
        this.telegraphs.push({
          ...base,
          kind: "radial",
          x: this.player.x,
          y: this.player.y,
          radius: 70,
          until: now + pattern.telegraphMs + 200,
        });
      }
    } else if (this.bossId === "mire-cantor") {
      this.telegraphs.push({ ...base, kind: "ring", radius: 110, width: 34 });
      const clone = this.add.image(this.boss.x + 90, this.boss.y - 40, BOSS_SPRITE[this.bossId]).setScale(2.6).setAlpha(0.45).setDepth(34);
      this.clones.push(clone);
      if (phase >= 1) {
        this.boss.setPosition(this.player.x + 80, this.player.y - 40);
        this.telegraphs.push({ ...base, kind: "radial", x: this.player.x, y: this.player.y, radius: 64 });
      }
    } else {
      this.telegraphs.push({ ...base, kind: "dash", radius: 260, width: 46 });
      this.telegraphs.push({
        ...base,
        kind: "crosshair",
        x: this.player.x,
        y: this.player.y,
        radius: 48,
        until: now + pattern.telegraphMs + 160,
      });
      if (phase >= 1) {
        this.telegraphs.push({
          ...base,
          kind: "crosshair",
          x: this.player.x + 70,
          y: this.player.y - 40,
          radius: 48,
          until: now + pattern.telegraphMs + 320,
        });
      }
      if (phase >= 2) {
        this.telegraphs.push({ ...base, kind: "lane", width: 54, radius: 480 });
      }
    }
    this.boss.setTint(0xff6b6b);
    this.time.delayedCall(pattern.telegraphMs, () => this.boss.clearTint());
    this.bossAttackCd = pattern.cooldownMs;
  }

  private resolveTelegraphs(): void {
    const now = this.time.now;
    const session = runtime.requireSession();
    this.telegraphs = this.telegraphs.filter((tel) => {
      if (now < tel.until) return true;
      this.telegraphActive = this.telegraphs.length > 1;
      if (this.playerHitBy(tel) && this.dashMs <= 0) {
        if (session.damagePlayer(tel.damage, "down")) {
          soundEngine.sfx("hit");
          this.player.setTint(0xffffff);
          this.time.delayedCall(90, () => this.player.clearTint());
          this.cameras.main.shake(90, 0.006);
          const ang = Math.atan2(this.player.y - tel.y, this.player.x - tel.x);
          this.player.x += Math.cos(ang) * tel.knockback * 0.4;
          this.player.y += Math.sin(ang) * tel.knockback * 0.4;
        }
      }
      return false;
    });
    if (this.telegraphs.length === 0) this.telegraphActive = false;
  }

  private playerHitBy(tel: Telegraph): boolean {
    const dx = this.player.x - tel.x;
    const dy = this.player.y - tel.y;
    const dist = Math.hypot(dx, dy);
    if (tel.kind === "radial" || tel.kind === "crosshair") return dist <= tel.radius;
    if (tel.kind === "ring") return dist <= tel.radius + tel.width && dist >= tel.radius - 8;
    if (tel.kind === "cone") {
      if (dist > tel.radius) return false;
      const ang = Math.atan2(dy, dx);
      return Math.abs(Phaser.Math.Angle.Wrap(ang - tel.angle)) < 0.7;
    }
    const proj = dx * Math.cos(tel.angle) + dy * Math.sin(tel.angle);
    const perp = Math.abs(-dx * Math.sin(tel.angle) + dy * Math.cos(tel.angle));
    return proj > 0 && proj < tel.radius && perp < tel.width / 2;
  }

  private drawTelegraphs(): void {
    this.telegraphGfx.clear();
    for (const tel of this.telegraphs) {
      this.telegraphGfx.fillStyle(0xf23848, 0.55);
      this.telegraphGfx.lineStyle(6, 0xffe08a, 1);
      if (tel.kind === "cone") {
        this.telegraphGfx.slice(tel.x, tel.y, tel.radius, tel.angle - 0.7, tel.angle + 0.7, false);
        this.telegraphGfx.fillPath();
      } else if (tel.kind === "ring") {
        this.telegraphGfx.strokeCircle(tel.x, tel.y, tel.radius);
        this.telegraphGfx.strokeCircle(tel.x, tel.y, tel.radius + tel.width);
      } else if (tel.kind === "lane" || tel.kind === "dash") {
        const x2 = tel.x + Math.cos(tel.angle) * tel.radius;
        const y2 = tel.y + Math.sin(tel.angle) * tel.radius;
        this.telegraphGfx.lineBetween(tel.x, tel.y, x2, y2);
        this.telegraphGfx.strokeCircle(x2, y2, 10);
      } else if (tel.kind === "crosshair") {
        this.telegraphGfx.strokeCircle(tel.x, tel.y, tel.radius);
        this.telegraphGfx.lineBetween(tel.x - 16, tel.y, tel.x + 16, tel.y);
        this.telegraphGfx.lineBetween(tel.x, tel.y - 16, tel.x, tel.y + 16);
      } else {
        this.telegraphGfx.strokeCircle(tel.x, tel.y, tel.radius);
        this.telegraphGfx.fillCircle(tel.x, tel.y, tel.radius);
      }
    }
  }

  private spawnMinion(x: number, y: number): void {
    const sprite = this.add.image(x, y, "px_marine_0").setScale(4).setDepth(35);
    this.minions.push({ sprite, x, y, hp: 24 });
  }

  private updateMinions(dt: number): void {
    const session = runtime.requireSession();
    for (const minion of this.minions) {
      const ang = Math.atan2(this.player.y - minion.y, this.player.x - minion.x);
      minion.x += Math.cos(ang) * MINION_SPEED * (dt / 1000);
      minion.y += Math.sin(ang) * MINION_SPEED * (dt / 1000);
      minion.sprite.setPosition(minion.x, minion.y);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, minion.x, minion.y) < 28 && this.dashMs <= 0) {
        if (session.damagePlayer(1, "down")) {
          this.player.setTint(0xffffff);
          this.time.delayedCall(90, () => this.player.clearTint());
          this.cameras.main.shake(90, 0.006);
        }
      }
    }
  }

  private updateFissures(): void {
    const now = this.time.now;
    this.fissures = this.fissures.filter((fissure) => {
      if (now > fissure.until) return false;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, fissure.x, fissure.y) < 36 && this.dashMs <= 0) {
        runtime.requireSession().damagePlayer(1, "down");
      }
      return true;
    });
  }

  private floatDamage(x: number, y: number, damage: number, crit: boolean): void {
    const text = this.add
      .text(x, y, crit ? `-${damage} CRIT!` : `-${damage}!`, {
        fontFamily: PX_FONT,
        fontSize: FONT.button,
        fontStyle: "bold",
        color: crit ? "#ffe08a" : "#8ef7ff",
        stroke: "#09101a",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(70);
    this.tweens.add({
      targets: text,
      y: y - 36,
      alpha: 0,
      duration: 700,
      onComplete: () => text.destroy(),
    });
  }

  private onVictory(): void {
    const session = runtime.requireSession();
    const boss = getBoss(this.bossId);
    soundEngine.sfx("victory");
    if (this.bossId === "admiral-veyra") {
      session.resolveEndingIfReady();
      runtime.overlay = "ending";
    } else {
      runtime.claimed = {
        islandId: this.islandId,
        bossId: this.bossId,
        artId: boss.rewards.echoArtId ?? null,
      };
      runtime.overlay = "claimed";
    }
    void session.autosave();
  }

  private renderHud(): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    const boss = getBoss(this.bossId);
    const runtimeBoss = snap.bosses[this.bossId];
    const phaseLabel =
      runtimeBoss.phaseIndex >= 2 ? "FINAL PHASE" : runtimeBoss.phaseIndex === 1 ? "PHASE 2" : "PHASE 1";
    const hpKey = `${runtimeBoss.hp}|${phaseLabel}`;
    if (hpKey !== this.hpKey) {
      // Drawing the bar makes new text; only do it when the health or phase changes.
      this.hpKey = hpKey;
      for (const node of this.hpNodes) node.destroy();
      this.hpNodes = [];
      const before = this.children.length;
      drawBossHpBar(
        this,
        boss.name.toUpperCase(),
        getIsland(this.islandId).name.toUpperCase(),
        runtimeBoss.hp / runtimeBoss.maxHp,
        phaseLabel,
      );
      this.hpNodes.push(...this.children.list.slice(before));
    }
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    this.hud.render({
      mode: "boss",
      locationLabel: `BOSS ARENA · ${getIsland(this.islandId).name.toUpperCase()}`,
      hideTouch: runtime.overlay !== "none",
      interactPrompt: null,
      windglass: session.windglass(),
      echoCharge: def && artId ? echoChargeRatio(artId, snap.echo.charge[artId] ?? 0, def.maxCharge) : 0,
      echoName: runtime.activeEchoName(),
      echoColor: runtime.activeEchoColor(),
      gold: snap.gold,
      hearts: snap.player.hearts,
      maxHearts: snap.player.maxHearts,
      heat: snap.heat,
      heatPhase: session.heatPhase(),
      bounty: session.bounty,
      bountyTier: session.bountyTier(),
      dashReady: this.dashCd <= 0,
      echoCooldown: def && artId ? echoCooldownRatio(artId, snap.echo.cooldownRemainingMs[artId] ?? 0, def.cooldownMs) : 0,
      joystick: this.controls.visual(),
      showSwap: socketsShowSwap(),
    });
  }

  private checkDefeat(): void {
    if (this.defeated) return;
    if (runtime.requireSession().snapshot.player.hearts > 0) return;
    this.defeated = true;
    runtime.defeatKind = "boss";
    runtime.overlay = "defeat";
  }

  private retryDefeat(): void {
    const session = runtime.requireSession();
    session.resetBossFight(this.bossId);
    session.retryAfterDefeat();
    runtime.overlay = "none";
    this.scene.restart();
  }

  private inspect() {
    return {
      player: { x: this.player.x, y: this.player.y },
      ship: { x: this.player.x, y: this.player.y },
      joystick: this.controls.visual(),
      colliders: [],
      water: [],
      interactTarget: null,
      hudTop: this.hud.hudTop(),
      boss: { x: this.boss.x, y: this.boss.y },
      chestsRemaining: 0,
      guardsAlive: this.minions.length,
      bossHp: runtime.requireSession().snapshot.bosses[this.bossId].hp,
      bossPhase: runtime.requireSession().snapshot.bosses[this.bossId].phaseIndex,
      bossDefeated: runtime.requireSession().snapshot.bosses[this.bossId].defeated,
      dashReady: this.dashCd <= 0,
      patrolCount: 0,
      patrolHp: 0,
      ui: [...HUD_UI],
      swingActive: this.swingMs > 0,
      lastDamage: this.lastDamage,
      lootPopup: null,
      marinesChasing: this.minions.length,
      echoCooldown: 0,
      ...runtime.sessionFields(),
    };
  }

  private bindDebug(): void {
    runtime.debugActions = {
      attack: () => {
        this.queuedAttack = true;
        this.player.setPosition(this.boss.x - 40, this.boss.y);
      },
      dash: () => {
        this.queuedDash = true;
      },
      fireEcho: () => {
        this.queuedEcho = true;
      },
      openLog: () => {
        runtime.overlay = "log";
      },
      openBuild: () => {
        runtime.overlay = "build";
      },
      closeOverlay: () => {
        runtime.overlay = "none";
      },
      setSail: () => {
        runtime.overlay = "none";
        const island = getIsland(this.islandId);
        runtime.requireSession().undockToSea(
          { x: dockPoint(island).x, y: dockPoint(island).y + island.dockingRadius + 30 },
          1.4,
        );
        this.scene.start("sea");
      },
      bossHp: () => runtime.requireSession().snapshot.bosses[this.bossId].hp,
      bossTelegraph: () => this.telegraphActive || this.telegraphs.length > 0,
      shipwreck: () => {
        runtime.requireSession().forceShipwreck();
      },
      grantGold: (amount) => runtime.requireSession().addGold(amount),
      healFull: () => runtime.requireSession().healFull(),
      grantInvulnerability: (durationMs) => runtime.requireSession().grantInvulnerability(durationMs),
      setHeat: (heat) => runtime.requireSession().setHeat(heat),
      retryDefeat: () => this.retryDefeat(),
      downPlayer: () => {
        const session = runtime.requireSession();
        session.clearInvulnerability();
        session.damagePlayer(99, "down");
        this.checkDefeat();
      },
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      placeNearBoss: () => this.player.setPosition(this.boss.x - 80, this.boss.y),
      setBossHp: (hp) => runtime.requireSession().setBossHp(this.bossId, hp),
      unlockEcho: (artId) => {
        const session = runtime.requireSession();
        session.unlockEcho(artId);
        session.fillEchoCharge(artId);
      },
      forceChoice: (choiceId, optionId) => {
        try {
          runtime.requireSession().resolveChoice(choiceId, optionId);
        } catch {
          // Choice may already be recorded.
        }
      },
      returnToTitle: () => {
        runtime.overlay = "none";
        runtime.continueSummary = runtime.requireSession().continueSummary();
        this.scene.start("title");
      },
      newVoyage: () => {
        runtime.startNewVoyage();
        this.scene.start("sea");
      },
    };
  }
}

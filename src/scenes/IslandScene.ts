import Phaser from "phaser";
import { getBoss, getIsland } from "../core/worldData";
import type { IslandId } from "../core/types";
import { getIslandLayout, isOnPier, slideMove } from "../core/islandLayout";
import { computeKnockback, slashHitsTarget } from "../core/combatMath";
import { islandMarineCount, marineHitPoints } from "../core/heatAndChoices";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { FOOT_DASH_SPEED, FOOT_WALK_SPEED } from "../input/stickMath";
import { MARINE_PATROL_SPEED, frameDeltaMs, stepFootVelocity } from "../input/movement";
import {
  MARINE_HIT_RANGE,
  MARINE_NOTICE_MS,
  MARINE_RECOVER_MS,
  MARINE_STRIKE_RANGE,
  MARINE_WINDUP_MS,
  marineChaseSpeed,
  marineKeepsChase,
  marineShouldNotice,
} from "../input/marineAi";
import { LiveHud, echoChargeRatio, echoCooldownRatio, socketsShowSwap } from "../ui/liveHud";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";
import { FONT } from "../ui/fonts";
import { HUD_UI } from "../ui/layout";
import { PX_FONT } from "../v7/pixelUi";

type MarineState = "patrol" | "notice" | "chase" | "windup" | "recover";

interface Walker {
  sprite: Phaser.GameObjects.Image;
  alert: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  homeX: number;
  homeY: number;
  state: MarineState;
  stateMs: number;
  flashMs: number;
  hitOnce: boolean;
  provoked: boolean;
  patrolDir: number;
}

interface IslandNpc {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  choiceId: string | null;
  rumorId: string | null;
  name: string;
}

interface LootDrop {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  gold: number;
}

export class IslandScene extends Phaser.Scene {
  private islandId: IslandId = "lantern-quay";
  private controls!: GameControls;
  private hud!: LiveHud;
  private overlays!: OverlayLayer;
  private player!: Phaser.GameObjects.Image;
  private ship!: Phaser.GameObjects.Image;
  private facing: "down" | "up" | "left" | "right" = "down";
  private attackCd = 0;
  private dashMs = 0;
  private dashCd = 0;
  private swingMs = 0;
  private lastDamage = 0;
  private walkBob = 0;
  private footVx = 0;
  private footVy = 0;
  private walkStep = 0;
  private ripples: Phaser.GameObjects.Image[] = [];
  private npcs: IslandNpc[] = [];
  private guards: Walker[] = [];
  private crates: Phaser.GameObjects.Image[] = [];
  private drops: LootDrop[] = [];
  private lava: Array<{ x: number; y: number; w: number; h: number }> = [];
  private prompt: string | null = null;
  private queuedAttack = false;
  private queuedDash = false;
  private queuedEcho = false;
  private queuedTalk = false;
  private lootPopup: string | null = null;
  private lootPopupMs = 0;
  private lootText: Phaser.GameObjects.Text | null = null;
  private slashFx: Phaser.GameObjects.Image | null = null;
  private defeated = false;

  constructor() {
    super("island");
  }

  create(): void {
    this.islandId = runtime.pendingIsland ?? "lantern-quay";
    runtime.sceneKey = "island";
    runtime.overlay = "none";
    runtime.dialogue = null;
    this.npcs = [];
    this.guards = [];
    this.crates = [];
    this.drops = [];
    this.ripples = [];
    this.lava = [];
    this.prompt = null;
    this.facing = "down";
    this.walkBob = 0;
    this.footVx = 0;
    this.footVy = 0;
    this.walkStep = 0;
    this.swingMs = 0;
    this.lastDamage = 0;
    this.lootPopup = runtime.islandNotice;
    this.lootPopupMs = runtime.islandNotice ? 2400 : 0;
    runtime.islandNotice = null;
    this.defeated = false;
    const session = runtime.requireSession();
    session.setMode("foot");
    soundEngine.playMusic("island");
    this.cameras.main.setBackgroundColor("#1d89ab");
    this.buildMap();
    const layout = getIslandLayout(this.islandId);
    this.player = this.add.image(layout.spawn.x, layout.spawn.y, "px_captain_down_0").setScale(4.4).setDepth(40);
    this.cameras.main.setBounds(0, 0, layout.mapWidth, layout.mapHeight);
    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.cameras.main.setDeadzone(72, 48);
    this.controls = new GameControls(this);
    this.hud = new LiveHud(this);
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();
  }

  update(_time: number, delta: number): void {
    const session = runtime.requireSession();
    const dt = frameDeltaMs(delta);
    session.tick(dt);
    this.controls.hideTouch = runtime.overlay !== "none";
    this.controls.showSwap = socketsShowSwap();
    this.controls.showInteract = this.prompt !== null && runtime.overlay === "none";
    this.controls.update(dt);
    const input = this.controls.poll();
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.dashMs = Math.max(0, this.dashMs - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.swingMs = Math.max(0, this.swingMs - dt);
    this.lootPopupMs = Math.max(0, this.lootPopupMs - dt);
    if (this.lootPopupMs <= 0) this.lootPopup = null;
    if (this.slashFx) {
      this.slashFx.setAlpha(Math.max(0, this.swingMs / 420));
      if (this.swingMs <= 0) {
        this.slashFx.destroy();
        this.slashFx = null;
      }
    }

    if (runtime.overlay === "none" && !this.defeated) {
      if (input.log) runtime.overlay = "log";
      if (input.build) runtime.overlay = "build";
      if (input.swap) session.swapEchoSockets();
      this.walk(input.axisX, input.axisY, dt);
      if (input.dash || this.queuedDash) this.tryDash();
      if (input.attack || this.queuedAttack) this.slash();
      if (input.echo || this.queuedEcho) this.fireEcho();
      if (input.interact || this.queuedTalk) this.interact();
    } else if (runtime.overlay === "dialogue" && (input.interact || this.queuedTalk)) {
      runtime.overlay = "none";
    }
    this.queuedAttack = false;
    this.queuedDash = false;
    this.queuedEcho = false;
    this.queuedTalk = false;

    this.updateGuards(dt);
    this.updateDrops();
    this.updateHazards();
    this.updateRipples();
    this.updatePrompt();
    this.syncHeatSpawns();
    this.checkDefeat();
    this.renderHud();
    this.overlays.refresh();
    runtime.publishInspection(this.inspect());
  }

  private buildMap(): void {
    const island = getIsland(this.islandId);
    const layout = getIslandLayout(this.islandId);
    this.paintGround(island.biome, layout);
    this.drawPier(layout);
    this.ship = this.add
      .image(layout.ship.x, layout.ship.y, "px_player_sloop")
      .setScale(3)
      .setRotation(1.57)
      .setDepth(22);
    this.add
      .image((layout.ship.x + layout.pier.x) / 2 + 8, layout.ship.y - 6, "px_mooring_rope")
      .setScale(2.2)
      .setDepth(23);

    for (const house of layout.houses) {
      this.buildHouse(house.x, house.y, house.redRoof);
    }
    if (island.biome === "bell-market") {
      for (const x of [500, 640, 820, 980]) {
        this.add.image(x, 322, "px_market_stall").setScale(3).setDepth(26);
      }
    }
    if (island.biome === "glass-reef") {
      this.add.image(900, 220, "px_shrine_pedestal").setScale(2.6).setDepth(26);
    }
    if (island.biome === "mire-mangrove") {
      this.add.image(980, 260, "px_swamp_lantern").setScale(2.4).setDepth(24);
      this.add.image(700, 300, "px_swamp_lantern").setScale(2.2).setDepth(24);
    }
    if (island.biome === "iron-citadel") {
      this.add.image(500, 160, "px_armada_banner").setScale(2.6).setDepth(24);
      this.add.image(900, 160, "px_armada_banner").setScale(2.6).setDepth(24);
      this.add.image(1080, 360, "px_cannon_fort").setScale(2.6).setDepth(24);
    }
    if (island.biome === "cinder-volcanic") {
      this.lava = [
        { x: 540, y: 180, w: 28, h: 180 },
        { x: 700, y: 420, w: 220, h: 24 },
      ];
      for (const pool of this.lava) {
        this.add.image(pool.x + pool.w / 2, pool.y + pool.h / 2, "px_lava_pool").setScale(3).setDepth(18);
      }
    }
    if (island.biome === "lantern-harbor") {
      this.add.image(980, 188, "px_lighthouse_harbor").setScale(2.6).setDepth(24);
      for (const post of [
        { x: 360, y: 300 },
        { x: 360, y: 430 },
        { x: 500, y: 360 },
        { x: 640, y: 360 },
      ]) {
        this.add.image(post.x, post.y, "px_lantern_post").setScale(2.2).setDepth(23);
      }
      this.add.image(318, 300, "px_barrel").setScale(2.4).setDepth(24);
      this.add.image(318, 430, "px_crate").setScale(2.4).setDepth(24);
      this.add.image(860, 470, "px_barrel").setScale(2.2).setDepth(24);
      this.add.image(1020, 430, "px_crate").setScale(2.3).setDepth(24);
    }
    for (const tree of layout.trees) {
      const key = island.biome === "mire-mangrove" ? "px_mangrove" : island.biome === "glass-reef" ? "px_coral" : "px_palm_tree";
      this.add.image(tree.x, tree.y, key).setScale(2.4).setDepth(24);
    }

    const choice = island.choices[0];
    const leadSprite = island.biome === "lantern-harbor" ? "px_npc_dockmother" : "tiny_dungeon";
    const lead =
      leadSprite === "tiny_dungeon"
        ? this.add.image(layout.npc.x, layout.npc.y, "tiny_dungeon", 86).setScale(3.4).setDepth(35)
        : this.add.image(layout.npc.x, layout.npc.y, leadSprite).setScale(4.2).setDepth(35);
    this.npcs.push({
      sprite: lead,
      x: layout.npc.x,
      y: layout.npc.y,
      choiceId: choice?.id ?? null,
      rumorId: island.rumors[0]?.id ?? null,
      name: choice?.npcName ?? "Harbor Voice",
    });
    this.add.image(layout.npc.x + 8, layout.npc.y - 52, "px_talk_badge").setScale(2.2).setDepth(45);

    for (const extra of layout.extraNpcs) {
      this.npcs.push({
        sprite: this.add.image(extra.x, extra.y, extra.sprite).setScale(4.2).setDepth(35),
        x: extra.x,
        y: extra.y,
        choiceId: null,
        rumorId: island.rumors[0]?.id ?? null,
        name: extra.name,
      });
      this.add.image(extra.x + 8, extra.y - 52, "px_talk_badge").setScale(2.2).setDepth(45);
    }

    for (const chestPos of layout.chests) {
      const chest = this.add.image(chestPos.x, chestPos.y, "px_chest").setScale(2.8).setDepth(26);
      this.crates.push(chest);
    }

    this.syncHeatSpawns(true);

    const boss = getBoss(island.bossId);
    this.add.image(layout.bossGate.x - 28, layout.bossGate.y - 20, "px_iron_wall").setScale(3.2).setDepth(20);
    this.add.image(layout.bossGate.x + 28, layout.bossGate.y - 20, "px_iron_wall").setScale(3.2).setDepth(20);
    this.add.image(layout.bossGate.x, layout.bossGate.y + 18, "tiny_dungeon", 57).setScale(3.2).setDepth(21);
    this.add
      .text(layout.bossGate.x, layout.bossGate.y - 78, runtime.requireSession().snapshot.bosses[boss.id].defeated ? "CLAIMED" : "BOSS GATE", {
        fontFamily: PX_FONT,
        fontSize: FONT.hud,
        fontStyle: "bold",
        color: "#fde047",
      })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private paintGround(
    biome: string,
    layout: ReturnType<typeof getIslandLayout>,
  ): void {
    const tile = 16;
    const cols = Math.ceil(layout.mapWidth / tile);
    const rows = Math.ceil(layout.mapHeight / tile);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = col * tile + tile / 2;
        const y = row * tile + tile / 2;
        const shore = 188 + Math.round(Math.sin(row * 0.7) * 10) + ((row * 3) % 5);
        let key = "px_grass_tile";
        if (x < shore) key = "px_water_tile";
        else if (x < shore + 56) key = "px_sand_tile";
        else if (biome === "lantern-harbor" && this.onHarborPath(x, y)) key = "px_cobble_tile";
        else if (biome === "bell-market" && x > 280 && x < 1100 && y > 80 && y < 520) key = "px_cobble_tile";
        else if (biome === "cinder-volcanic") key = (col + row) % 3 === 0 ? "px_sand_tile" : "px_grass_tile";
        else if (biome === "iron-citadel" && (col + row) % 4 === 0) key = "px_cobble_tile";
        this.add.image(x, y, key).setScale(0.5).setDepth(key === "px_water_tile" ? 1 : 2);
        if (key === "px_water_tile" && (col + row) % 3 === 0) {
          const ripple = this.add.image(x, y, "px_wave_crest").setScale(2).setDepth(3).setAlpha(0.7);
          ripple.setData("baseX", x);
          this.ripples.push(ripple);
        }
        if (x >= shore - 8 && x <= shore + 18) {
          this.add.image(x, y, "px_foam_tile").setScale(0.55).setDepth(4).setAlpha(0.85);
        }
      }
    }
  }

  private onHarborPath(x: number, y: number): boolean {
    const fromPier = x >= 340 && x <= 860 && y >= 352 && y <= 392;
    const toTown = x >= 536 && x <= 568 && y >= 268 && y <= 470;
    const quayWalk = x >= 360 && x <= 408 && y >= 392 && y <= 500;
    return fromPier || toTown || quayWalk;
  }

  private drawPier(layout: ReturnType<typeof getIslandLayout>): void {
    const pier = layout.pier;
    for (let x = pier.x; x < pier.x + pier.w; x += 48) {
      for (let y = pier.y; y < pier.y + pier.h; y += 32) {
        this.add.image(x + 24, y + 16, "px_pier_deck").setDepth(12);
      }
    }
    for (const post of [
      { x: pier.x + 8, y: pier.y + 8 },
      { x: pier.x + 8, y: pier.y + pier.h - 4 },
      { x: pier.x + pier.w - 10, y: pier.y + 8 },
      { x: pier.x + pier.w - 10, y: pier.y + pier.h - 4 },
      { x: pier.x + pier.w / 2, y: pier.y - 2 },
      { x: pier.x + pier.w / 2, y: pier.y + pier.h + 6 },
    ]) {
      this.add.image(post.x, post.y, "px_dock_post").setScale(1.6).setDepth(13);
    }
  }

  private updateRipples(): void {
    const t = this.time.now / 400;
    for (let i = 0; i < this.ripples.length; i += 1) {
      const ripple = this.ripples[i];
      if (!ripple) continue;
      const baseX = Number(ripple.getData("baseX") ?? ripple.x);
      ripple.x = baseX + Math.sin(t + i) * 3;
      ripple.setAlpha(0.35 + (Math.sin(t * 1.4 + i) + 1) * 0.25);
    }
  }

  private buildHouse(x: number, y: number, redRoof: boolean): void {
    const rTop = redRoof ? [52, 53, 53, 54] : [48, 49, 49, 50];
    const rBot = redRoof ? [64, 65, 65, 66] : [60, 61, 61, 62];
    const wall = redRoof ? [72, 73, 73, 75] : [76, 77, 77, 79];
    const door = redRoof ? [84, 85, 84, 84] : [88, 89, 88, 88];
    for (let i = 0; i < 4; i += 1) {
      this.add.image(x + i * 48 + 24, y + 24, "tiny_town", rTop[i] ?? 52).setScale(3).setDepth(25);
      this.add.image(x + i * 48 + 24, y + 72, "tiny_town", rBot[i] ?? 64).setScale(3).setDepth(25);
      this.add.image(x + i * 48 + 24, y + 120, "tiny_town", wall[i] ?? 72).setScale(3).setDepth(24);
      this.add.image(x + i * 48 + 24, y + 168, "tiny_town", door[i] ?? 84).setScale(3).setDepth(24);
    }
  }

  private facingVec(): { x: number; y: number } {
    if (this.facing === "left") return { x: -1, y: 0 };
    if (this.facing === "right") return { x: 1, y: 0 };
    if (this.facing === "up") return { x: 0, y: -1 };
    return { x: 0, y: 1 };
  }

  private walk(axisX: number, axisY: number, dt: number): void {
    const layout = getIslandLayout(this.islandId);
    const top = this.dashMs > 0 ? FOOT_DASH_SPEED : FOOT_WALK_SPEED;
    const vel = stepFootVelocity(this.footVx, this.footVy, axisX * top, axisY * top, dt);
    this.footVx = vel.vx;
    this.footVy = vel.vy;
    const stepX = vel.vx * (dt / 1000);
    const stepY = vel.vy * (dt / 1000);
    // Split long low-fps steps so a dash cannot skip through a tree collider.
    const steps = Math.max(1, Math.ceil(Math.hypot(stepX, stepY) / 24));
    let next = { x: this.player.x, y: this.player.y };
    for (let i = 0; i < steps; i += 1) {
      next = slideMove(layout, next.x, next.y, next.x + stepX / steps, next.y + stepY / steps, 16);
    }
    // A wall stops the captain; don't keep pushing into it.
    if (Math.abs(next.x - this.player.x) < Math.abs(stepX) * 0.5) this.footVx = 0;
    if (Math.abs(next.y - this.player.y) < Math.abs(stepY) * 0.5) this.footVy = 0;
    this.player.setPosition(next.x, next.y);
    const moving = axisX !== 0 || axisY !== 0;
    if (moving) {
      this.walkBob += dt / 90;
      this.walkStep = Math.floor(this.walkBob) % 2;
      if (Math.abs(axisX) >= Math.abs(axisY)) {
        this.facing = axisX >= 0 ? "right" : "left";
      } else {
        this.facing = axisY >= 0 ? "down" : "up";
      }
    } else {
      this.walkStep = 0;
    }
    const frame =
      this.facing === "up"
        ? `px_captain_up_${this.walkStep}`
        : this.facing === "down"
          ? `px_captain_down_${this.walkStep}`
          : `px_captain_side_${this.walkStep}`;
    this.player.setTexture(frame);
    this.player.setFlipX(this.facing === "left");
    this.player.setAlpha(this.dashMs > 0 ? 0.55 : 1);
    if (moving) {
      this.player.y += Math.sin(this.walkBob) * 1.2;
    }
  }

  private tryDash(): void {
    if (this.dashCd > 0) return;
    this.dashMs = 220;
    this.dashCd = 900;
    runtime.requireSession().grantInvulnerability(280);
    const dir = this.facingVec();
    const layout = getIslandLayout(this.islandId);
    const next = slideMove(layout, this.player.x, this.player.y, this.player.x + dir.x * 54, this.player.y + dir.y * 54, 16);
    this.player.setPosition(next.x, next.y);
    soundEngine.sfx("dash");
  }

  private slash(): void {
    if (this.attackCd > 0) return;
    this.attackCd = 280;
    this.swingMs = 420;
    soundEngine.sfx("slash");
    const session = runtime.requireSession();
    const dmg = session.derivedStats().cutlassDamage;
    const face = this.facingVec();
    const arcX = this.player.x + face.x * 28;
    const arcY = this.player.y + face.y * 18;
    if (this.slashFx) this.slashFx.destroy();
    this.slashFx = this.add.image(arcX, arcY, "px_slash_arc").setScale(5.4).setDepth(48);
    this.slashFx.setFlipX(this.facing === "left");
    this.slashFx.setRotation(this.facing === "up" ? -1.2 : this.facing === "down" ? 1.2 : 0);
    let hit = false;
    for (const guard of this.guards) {
      if (!slashHitsTarget({ x: this.player.x, y: this.player.y }, face, { x: guard.x, y: guard.y }, 62)) continue;
      guard.hp -= dmg;
      guard.flashMs = 140;
      const kb = computeKnockback({ x: this.player.x, y: this.player.y }, { x: guard.x, y: guard.y }, 26);
      const layout = getIslandLayout(this.islandId);
      const pushed = slideMove(layout, guard.x, guard.y, guard.x + kb.vx, guard.y + kb.vy, 14);
      guard.x = pushed.x;
      guard.y = pushed.y;
      this.floatDamage(guard.x, guard.y - 36, dmg);
      this.lastDamage = dmg;
      session.chargeEquippedArts();
      soundEngine.sfx("hit");
      hit = true;
      guard.provoked = true;
      if (!guard.hitOnce) {
        guard.hitOnce = true;
        session.raiseHeat(1);
      }
    }
    if (hit) this.cameras.main.shake(60, 0.003);
    this.guards = this.guards.filter((guard) => {
      if (guard.hp > 0) return true;
      guard.sprite.destroy();
      guard.alert.destroy();
      this.spawnDrop(guard.x, guard.y, 12);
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
    const ring = this.add.image(this.player.x, this.player.y, "px_tempest_arc").setScale(3.4).setDepth(47).setAlpha(0.95);
    this.tweens.add({
      targets: ring,
      scale: 5.2,
      alpha: 0,
      duration: effect.durationMs,
      onComplete: () => ring.destroy(),
    });
    if (artId === "ash-shadow") {
      session.grantInvulnerability(effect.durationMs);
      this.player.setAlpha(0.4);
      this.time.delayedCall(effect.durationMs, () => this.player.setAlpha(1));
    }
    for (const guard of this.guards) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y) < effect.radius + 20) {
        guard.hp -= effect.damage;
        guard.flashMs = 140;
        this.floatDamage(guard.x, guard.y - 36, effect.damage);
        this.lastDamage = effect.damage;
        guard.provoked = true;
        if (!guard.hitOnce) {
          guard.hitOnce = true;
          session.raiseHeat(1);
        }
      }
    }
    this.guards = this.guards.filter((guard) => {
      if (guard.hp > 0) return true;
      guard.sprite.destroy();
      guard.alert.destroy();
      this.spawnDrop(guard.x, guard.y, 12);
      return false;
    });
  }

  private updateGuards(dt: number): void {
    const session = runtime.requireSession();
    const heat = session.snapshot.heat;
    let seen = false;
    for (const guard of this.guards) {
      guard.flashMs = Math.max(0, guard.flashMs - dt);
      guard.stateMs = Math.max(0, guard.stateMs - dt);
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y);
      const hostile = marineShouldNotice(heat, dist, guard.provoked);
      if (hostile) seen = true;

      if (guard.state === "patrol") {
        guard.x += guard.patrolDir * MARINE_PATROL_SPEED * (dt / 1000);
        if (Math.abs(guard.x - guard.homeX) > 36) guard.patrolDir *= -1;
        if (hostile) {
          guard.state = "notice";
          guard.stateMs = MARINE_NOTICE_MS;
        }
      } else if (guard.state === "notice") {
        if (guard.stateMs <= 0) guard.state = "chase";
      } else if (guard.state === "chase") {
        if (dist > MARINE_HIT_RANGE) {
          const ang = Math.atan2(this.player.y - guard.y, this.player.x - guard.x);
          const speed = marineChaseSpeed();
          const nextX = guard.x + Math.cos(ang) * speed * (dt / 1000);
          const nextY = guard.y + Math.sin(ang) * speed * (dt / 1000);
          const stepped = slideMove(getIslandLayout(this.islandId), guard.x, guard.y, nextX, nextY, 12);
          guard.x = stepped.x;
          guard.y = stepped.y;
        } else {
          guard.state = "windup";
          guard.stateMs = MARINE_WINDUP_MS;
        }
        if (!marineKeepsChase(heat, dist, guard.provoked)) {
          guard.state = "patrol";
        }
      } else if (guard.state === "windup") {
        guard.sprite.setTint(0xff6b6b);
        if (guard.stateMs <= 0) {
          guard.sprite.clearTint();
          if (dist < MARINE_STRIKE_RANGE && this.dashMs <= 0) {
            this.hurtPlayer(1);
          }
          guard.state = "recover";
          guard.stateMs = MARINE_RECOVER_MS;
        }
      } else if (guard.state === "recover") {
        if (guard.stateMs <= 0) {
          guard.state = marineShouldNotice(heat, dist, guard.provoked) || heat >= 1 ? "chase" : "patrol";
        }
      }

      guard.sprite.setPosition(guard.x, guard.y);
      guard.sprite.setTexture(guard.state === "chase" || guard.state === "windup" ? "px_marine_1" : "px_marine_0");
      if (guard.flashMs > 0) guard.sprite.setTint(0xffffff);
      else if (guard.state !== "windup") guard.sprite.clearTint();
      const showAlert = guard.state === "notice" || guard.state === "chase" || guard.state === "windup";
      guard.alert.setVisible(showAlert);
      guard.alert.setPosition(guard.x, guard.y - 46);
    }
    session.noteHeatSight(seen);
  }

  private hurtPlayer(amount: number): void {
    const session = runtime.requireSession();
    if (!session.damagePlayer(amount, "down")) return;
    soundEngine.sfx("hit");
    this.player.setTint(0xffffff);
    this.time.delayedCall(90, () => this.player.clearTint());
    this.cameras.main.shake(110, 0.008);
  }

  private checkDefeat(): void {
    if (this.defeated) return;
    if (runtime.requireSession().snapshot.player.hearts > 0) return;
    this.defeated = true;
    runtime.defeatKind = "island";
    runtime.overlay = "defeat";
  }

  private spawnDrop(x: number, y: number, gold: number): void {
    const sprite = this.add.image(x, y, "px_gold_drop").setScale(2.6).setDepth(34);
    this.drops.push({ sprite, x, y, gold });
  }

  private updateDrops(): void {
    const session = runtime.requireSession();
    this.drops = this.drops.filter((drop) => {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, drop.x, drop.y) > 38) return true;
      session.addGold(drop.gold);
      this.lootPopup = `+${drop.gold}g`;
      this.lootPopupMs = 900;
      soundEngine.sfx("coin");
      drop.sprite.destroy();
      return false;
    });
  }

  private floatDamage(x: number, y: number, damage: number): void {
    const text = this.add
      .text(x, y, `-${damage}`, {
        fontFamily: PX_FONT,
        fontSize: FONT.button,
        fontStyle: "bold",
        color: "#ffe08a",
        stroke: "#09101a",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(70);
    this.tweens.add({
      targets: text,
      y: y - 34,
      alpha: 0,
      duration: 720,
      onComplete: () => text.destroy(),
    });
  }

  private syncHeatSpawns(force = false): void {
    const island = getIsland(this.islandId);
    const heat = runtime.requireSession().snapshot.heat;
    const want = islandMarineCount(island.tier, heat);
    if (!force && this.guards.length >= want) return;
    const hp = marineHitPoints(island.tier, heat);
    while (this.guards.length < want) {
      const i = this.guards.length;
      const x = 800 + i * 62;
      const y = 430 + (i % 2) * 46;
      const sprite = this.add.image(x, y, "px_marine_0").setScale(4.2).setDepth(36);
      const alert = this.add.image(x, y - 46, "px_alert_mark").setScale(2.4).setDepth(46).setVisible(false);
      this.guards.push({
        sprite,
        alert,
        x,
        y,
        hp,
        maxHp: hp,
        homeX: x,
        homeY: y,
        state: "patrol",
        stateMs: 0,
        flashMs: 0,
        hitOnce: false,
        provoked: false,
        patrolDir: i % 2 === 0 ? 1 : -1,
      });
    }
  }

  private updateHazards(): void {
    for (const pool of this.lava) {
      if (
        this.player.x > pool.x &&
        this.player.x < pool.x + pool.w &&
        this.player.y > pool.y &&
        this.player.y < pool.y + pool.h
      ) {
        this.hurtPlayer(1);
      }
    }
  }

  private updatePrompt(): void {
    this.prompt = null;
    const layout = getIslandLayout(this.islandId);
    if (isOnPier(layout, this.player.x, this.player.y) || (this.player.x < 360 && this.player.y > 320 && this.player.y < 430)) {
      this.prompt = "SET SAIL";
      return;
    }
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, layout.bossGate.x, layout.bossGate.y) < 80) {
      const boss = getBoss(getIsland(this.islandId).bossId);
      this.prompt = runtime.requireSession().snapshot.bosses[boss.id].defeated ? "CLAIMED GATE" : "ENTER BOSS";
      return;
    }
    for (const npc of this.npcs) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y) < 70) {
        this.prompt = `TALK: ${npc.name.toUpperCase()}`;
        return;
      }
    }
    for (const crate of this.crates) {
      if (crate.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y) < 46) {
        this.prompt = "OPEN LOOT";
        return;
      }
    }
  }

  private interact(): void {
    if (this.prompt?.includes("SET SAIL")) {
      this.setSail();
      return;
    }
    if (this.prompt?.includes("ENTER BOSS")) {
      this.enterBoss();
      return;
    }
    for (const npc of this.npcs) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y) < 70) {
        this.talk();
        return;
      }
    }
    const session = runtime.requireSession();
    this.crates = this.crates.filter((crate) => {
      if (!crate.active) return false;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y) < 46) {
        const guarded = this.guards.some(
          (guard) => Phaser.Math.Distance.Between(guard.x, guard.y, crate.x, crate.y) < 160,
        );
        if (guarded) session.raiseHeat(1);
        this.spawnDrop(crate.x, crate.y - 8, 24);
        if (Math.random() < 0.35) session.healHearts(1);
        soundEngine.sfx("chest");
        crate.destroy();
        this.updateDrops();
        return false;
      }
      return true;
    });
  }

  private talk(): void {
    const island = getIsland(this.islandId);
    const session = runtime.requireSession();
    const npc =
      this.npcs.find((entry) => Phaser.Math.Distance.Between(this.player.x, this.player.y, entry.x, entry.y) < 70) ??
      this.npcs[0];
    const choice = island.choices[0];
    if (
      npc?.choiceId &&
      choice &&
      !session.snapshot.choices.some((record) => record.choiceId === choice.id)
    ) {
      const a = choice.options[0];
      const b = choice.options[1] ?? choice.options[0];
      const c = choice.options[2];
      if (!a || !b) return;
      const meta = (o: { heatDelta: number; goldDelta: number }) =>
        `${o.heatDelta >= 0 ? "+" : ""}${o.heatDelta} Heat · ${o.goldDelta >= 0 ? "+" : ""}${o.goldDelta}g`;
      runtime.dialogue = {
        choiceId: choice.id,
        speaker: choice.npcName.toUpperCase(),
        role: island.name.toUpperCase(),
        text: choice.prompt,
        portraitKey: "px_portrait_barkeep",
        optionA: { id: a.id, title: a.label.toUpperCase(), meta: meta(a) },
        optionB: { id: b.id, title: b.label.toUpperCase(), meta: meta(b) },
        ...(c ? { optionC: { id: c.id, title: c.label.toUpperCase(), meta: meta(c) } } : {}),
      };
      runtime.overlay = "dialogue";
      if (island.rumors[0]) {
        session.collectRumorSafe(island.rumors[0].id);
      }
      return;
    }
    const extra = getIslandLayout(this.islandId).extraNpcs.find((entry) => entry.name === npc?.name);
    const rumor = extra?.rumor ?? island.rumors[0]?.text ?? "The harbor keeps its own counsel.";
    if (island.rumors[0]) {
      session.collectRumorSafe(island.rumors[0].id);
    }
    runtime.dialogue = {
      choiceId: `lore-${npc?.name ?? "harbor"}`,
      speaker: (npc?.name ?? "Harbor Voice").toUpperCase(),
      role: island.name.toUpperCase(),
      text: rumor,
      portraitKey: "px_portrait_barkeep",
      optionA: { id: "close", title: "CLOSE", meta: "" },
      optionB: { id: "close", title: "CLOSE", meta: "" },
      loreOnly: true,
    };
    runtime.overlay = "dialogue";
    soundEngine.sfx("bottle");
  }

  private choose(optionId: string): void {
    const dialogue = runtime.dialogue;
    if (!dialogue) return;
    try {
      runtime.requireSession().resolveChoice(dialogue.choiceId, optionId);
      soundEngine.sfx("coin");
    } catch {
      // Choice may already be resolved or gold-gated.
    }
    runtime.overlay = "none";
    runtime.dialogue = null;
  }

  private enterBoss(): void {
    const island = getIsland(this.islandId);
    runtime.pendingBoss = island.bossId;
    runtime.pendingIsland = island.id;
    this.scene.start("boss");
  }

  private setSail(): void {
    const session = runtime.requireSession();
    const island = getIsland(this.islandId);
    session.undockToSea({ x: island.position.x, y: island.position.y + island.dockingRadius + 30 }, 1.4);
    void session.autosave();
    this.scene.start("sea");
  }

  private retryDefeat(): void {
    runtime.requireSession().retryAfterDefeat();
    runtime.overlay = "none";
    this.scene.restart();
  }

  private renderHud(): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    const island = getIsland(this.islandId);
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    this.hud.render({
      mode: "island",
      locationLabel: `TIER ${island.tier} · ${island.name.toUpperCase()}`,
      hideTouch: runtime.overlay !== "none",
      interactPrompt: runtime.overlay === "none" ? this.prompt : null,
      windglass: session.windglass(),
      echoCharge: def && artId ? echoChargeRatio(artId, snap.echo.charge[artId] ?? 0, def.maxCharge) : 0,
      echoName: runtime.activeEchoName(),
      echoColor: runtime.activeEchoColor(),
      gold: snap.gold,
      hearts: snap.player.hearts,
      maxHearts: snap.player.maxHearts,
      heat: snap.heat,
      heatPhase: session.heatPhase(),
      dashReady: this.dashCd <= 0,
      echoCooldown: def && artId ? echoCooldownRatio(artId, snap.echo.cooldownRemainingMs[artId] ?? 0, def.cooldownMs) : 0,
      joystick: this.controls.visual(),
      showSwap: socketsShowSwap(),
    });
    if (this.lootPopup) {
      if (!this.lootText) {
        this.lootText = this.add
          .text(this.player.x, this.player.y - 58, this.lootPopup, {
            fontFamily: PX_FONT,
            fontSize: FONT.button,
            fontStyle: "bold",
            color: "#fde047",
            stroke: "#09101a",
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(72);
      } else {
        this.lootText.setText(this.lootPopup);
        this.lootText.setPosition(this.player.x, this.player.y - 58);
        this.lootText.setVisible(true);
      }
    } else if (this.lootText) {
      this.lootText.setVisible(false);
    }
  }

  private inspect() {
    const layout = getIslandLayout(this.islandId);
    const session = runtime.requireSession();
    const artId = session.snapshot.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    return {
      player: { x: this.player.x, y: this.player.y },
      ship: { x: this.ship.x, y: this.ship.y },
      joystick: this.controls.visual(),
      colliders: layout.colliders,
      water: [layout.water],
      interactTarget: this.prompt,
      camera: { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY },
      hudTop: this.hud.hudTop(),
      chestsRemaining: this.crates.filter((crate) => crate.active).length,
      guardsAlive: this.guards.length,
      bossHp: 0,
      bossPhase: 0,
      bossDefeated: false,
      dashReady: this.dashCd <= 0,
      patrolCount: 0,
      patrolHp: 0,
      ui: [...HUD_UI],
      swingActive: this.swingMs > 0,
      lastDamage: this.lastDamage,
      lootPopup: this.lootPopup,
      marinesChasing: this.guards.filter((guard) => guard.state === "chase" || guard.state === "windup" || guard.state === "notice").length,
      echoCooldown: def && artId ? echoCooldownRatio(artId, session.snapshot.echo.cooldownRemainingMs[artId] ?? 0, def.cooldownMs) : 0,
      ...runtime.sessionFields(),
    };
  }

  private bindDebug(): void {
    runtime.debugActions = {
      talk: () => {
        this.player.setPosition(this.npcs[0]?.x ?? 560, (this.npcs[0]?.y ?? 404) + 20);
        this.talk();
      },
      choose: (optionId) => this.choose(optionId),
      openLog: () => {
        runtime.overlay = "log";
      },
      openBuild: () => {
        runtime.overlay = "build";
      },
      closeOverlay: () => {
        runtime.overlay = "none";
      },
      enterBoss: () => this.enterBoss(),
      setSail: () => this.setSail(),
      attack: () => {
        this.queuedAttack = true;
      },
      dash: () => {
        this.queuedDash = true;
      },
      fireEcho: () => {
        this.queuedEcho = true;
      },
      shipwreck: () => {
        runtime.requireSession().forceShipwreck();
        runtime.defeatKind = "sea";
        runtime.overlay = "defeat";
      },
      grantGold: (amount) => runtime.requireSession().addGold(amount),
      healFull: () => runtime.requireSession().healFull(),
      grantInvulnerability: (durationMs) => runtime.requireSession().grantInvulnerability(durationMs),
      setHeat: (heat) => runtime.requireSession().setHeat(heat),
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      placeAt: (x, y) => this.player.setPosition(x, y),
      placeNearGuard: () => {
        const guard = this.guards[0];
        if (!guard) return;
        this.player.setPosition(guard.x - 36, guard.y);
        this.facing = "right";
      },
      retryDefeat: () => this.retryDefeat(),
      downPlayer: () => {
        const session = runtime.requireSession();
        session.clearInvulnerability();
        session.damagePlayer(99, "down");
        this.checkDefeat();
      },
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

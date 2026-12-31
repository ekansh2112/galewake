import Phaser from "phaser";
import { BASE_IFRAMES_MS } from "../core/combatMath";
import { ISLANDS, allRumors, distance, dockableIslandAt, getIsland } from "../core/worldData";
import type { EchoArtId, IslandId } from "../core/types";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { lerpAngle } from "../input/stickMath";
import {
  ENEMY_SHOT_SPEED,
  PLAYER_SHOT_SPEED,
  SEA_DASH_IMPULSE,
  SEA_PATROL_CHASE_SPEED,
  SEA_PATROL_CRUISE_SPEED,
  SEA_PATROL_TURN_RATE,
  SEA_TEMPEST_IMPULSE,
  WAKE_FADE_PER_SEC,
  applyShipSteer,
  frameDeltaMs,
} from "../input/movement";
import { readSeaObjective } from "../core/seaObjective";
import { seaHunterCount } from "../core/bounty";
import { deriveStats } from "../core/upgrades";
import {
  SEA_FOG_VIEW_HEIGHT,
  SEA_FOG_VIEW_KEY,
  SEA_FOG_VIEW_WIDTH,
  SEA_GLINT_KEY,
  SEA_MIST_EDGE_KEYS,
  SEA_MIST_KEYS,
} from "../ui/seaMist";
import { bayer8, fogViewColor, mistFieldDensity, mistStamp } from "../ui/seaMistMath";
import { LiveHud, echoChargeRatio, echoCooldownRatio, socketsShowSwap } from "../ui/liveHud";
import { FONT } from "../ui/fonts";
import { HUD_UI } from "../ui/layout";
import { PX_FONT } from "../v7/pixelUi";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";

interface Patrol {
  sprite: Phaser.GameObjects.Image;
  cone: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  heading: number;
  hp: number;
  state: "patrol" | "chase" | "search";
  stateMs: number;
  fireCd: number;
  bounty: boolean;
  /** Shot at by the captain: hunts even at Heat 0. */
  provoked: boolean;
  lastSeen: { x: number; y: number };
}

/** How far a patrol's lookout sees; a wanted ship is spotted from farther away. */
function seaSightRange(heat: number): number {
  return 220 + heat * 50;
}
const SEA_SIGHT_HALF_ANGLE = 0.7;
/** A ship this close is noticed whichever way the lookout faces. */
const SEA_CLOSE_NOTICE = 130;
const SEA_LOSE_MARGIN = 220;
/** A chasing patrol stops closing in here and circles the ship. */
const SEA_STANDOFF = 130;
const SEA_SEARCH_MS = 4000;
const PATROL_RESYNC_MS = 1500;

interface Shot {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  fromPlayer: boolean;
  damage: number;
}

interface Pickup {
  sprite: Phaser.GameObjects.Image;
  kind: "bottle" | "crate" | "heart";
  rumorId?: string;
  gold?: number;
}

const HULL_IFRAMES_PER_LEVEL_MS = 150;

export class SeaScene extends Phaser.Scene {
  private controls!: GameControls;
  private hud!: LiveHud;
  private overlays!: OverlayLayer;
  private ship!: Phaser.GameObjects.Image;
  private vx = 0;
  private vy = 0;
  private heading = -1.2;
  private dashMs = 0;
  private dashCd = 0;
  private cannonCd = 0;
  private stealthMs = 0;
  private cinderMs = 0;
  private patrols: Patrol[] = [];
  private shots: Shot[] = [];
  private pickups: Pickup[] = [];
  private fogPixels: ImageData | null = null;
  private fogMask: Uint8Array | null = null;
  private fogDistRevealed: Float32Array | null = null;
  private fogDistClear: Float32Array | null = null;
  private mistBanks: Phaser.GameObjects.Image[] = [];
  private mistWisps: Phaser.GameObjects.Image[] = [];
  private seaGlints: Phaser.GameObjects.Image[] = [];
  private fogScrollX = Number.NaN;
  private fogScrollY = Number.NaN;
  private fogShipX = Number.NaN;
  private fogShipY = Number.NaN;
  private fogRevealCount = -1;
  private wake: Phaser.GameObjects.Image[] = [];
  private dockTarget: IslandId | null = null;
  private saveTimer = 0;
  private patrolSyncMs = 0;
  private queuedCannon = false;
  private queuedEcho = false;
  private queuedDash = false;
  private compassNeedleRad = -Math.PI / 2;

  constructor() {
    super("sea");
  }

  create(): void {
    runtime.sceneKey = "sea";
    runtime.overlay = "none";
    const session = runtime.requireSession();
    session.setMode("sea");
    soundEngine.playMusic("sea");
    this.cameras.main.setBackgroundColor("#105875");
    this.cameras.main.setBounds(0, 0, 6400, 6400);

    this.drawOcean();
    this.drawIslands();
    this.createSeaMist();
    this.spawnPickups();
    this.spawnPatrols();

    const snap = session.snapshot;
    this.heading = snap.player.heading;
    this.ship = this.add.image(snap.player.position.x, snap.player.position.y, "px_player_sloop").setScale(2.2).setDepth(30);
    this.cameras.main.startFollow(this.ship, true, 0.12, 0.12);

    this.controls = new GameControls(this);
    this.hud = new LiveHud(this);
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();
    this.input.once("pointerdown", () => soundEngine.unlock());
    session.on("player:salvaged", (result) => {
      runtime.lastSalvageFee = result.repairFee;
      runtime.lastSalvageDock = result.dockId;
      runtime.defeatKind = "sea";
      runtime.overlay = "defeat";
    });
  }

  update(time: number, delta: number): void {
    const session = runtime.requireSession();
    const dt = frameDeltaMs(delta);
    session.tick(dt);
    this.controls.hideTouch = runtime.overlay !== "none";
    this.controls.showSwap = socketsShowSwap();
    this.controls.showInteract = this.dockTarget !== null && runtime.overlay === "none";
    this.controls.update(dt);
    const input = this.controls.poll();

    if (runtime.overlay === "none") {
      if (input.log) runtime.overlay = "log";
      if (input.build) runtime.overlay = "build";
      if (input.swap) session.swapEchoSockets();
      this.steer(input.axisX, input.axisY, dt);
      if (input.dash || this.queuedDash) this.tryDash();
      if (input.attack || this.queuedCannon) this.fireCannons();
      if (input.echo || this.queuedEcho) this.fireEcho();
      if (input.interact && this.dockTarget) this.dock(this.dockTarget);
    }
    this.queuedCannon = false;
    this.queuedEcho = false;
    this.queuedDash = false;

    // Hold the sea still behind the shipwreck panel. Patrols kept firing at the wreck,
    // which salvaged it again (another fee) and, through moveShip, wrote the wreck spot
    // back over the safe dock, so SAIL AGAIN respawned the ship under the same guns.
    if (runtime.overlay !== "defeat") {
      this.integrate(dt);
      this.updatePatrols(dt);
      this.syncPatrolCount(dt);
      this.updateShots(dt);
      this.updatePickups();
    }
    this.updateFog(time);
    this.updateDockPrompt();
    this.renderHud(delta);
    this.overlays.refresh();
    runtime.publishInspection(this.inspect());

    this.saveTimer += dt;
    if (this.saveTimer > 8000) {
      this.saveTimer = 0;
      void session.autosave();
    }

  }

  private drawOcean(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x105875, 1);
    g.fillRect(0, 0, 6400, 6400);
    g.fillStyle(0x167191, 1);
    g.fillRect(400, 400, 5600, 5600);
    g.fillStyle(0x1d89ab, 0.55);
    for (let i = 0; i < 180; i += 1) {
      g.fillRect((i * 137) % 6200, (i * 89) % 6200, 18, 3);
    }
  }

  private drawIslands(): void {
    for (const island of ISLANDS) {
      const water = this.add.graphics().setDepth(4);
      water.fillStyle(0x52d6d0, 0.28);
      water.fillEllipse(island.position.x, island.position.y, island.radius * 2.2, island.radius * 1.4);
      if (island.biome === "cinder-volcanic") {
        this.add.image(island.position.x, island.position.y - 20, "px_volcano_island").setScale(2.4).setDepth(8);
      } else {
        const land = this.add.graphics().setDepth(6);
        const sand = island.biome === "iron-citadel" ? 0x6b7280 : island.biome === "mire-mangrove" ? 0x3d5a40 : 0xe8c982;
        const grass = island.biome === "glass-reef" ? 0x7ad7e0 : 0x4ea352;
        land.fillStyle(sand, 1);
        land.fillEllipse(island.position.x, island.position.y, island.radius * 1.5, island.radius);
        land.fillStyle(grass, 1);
        land.fillEllipse(island.position.x, island.position.y - 8, island.radius, island.radius * 0.62);
      }
      this.add.image(island.position.x - 40, island.position.y - 10, "px_palm_tree").setScale(2).setDepth(9);
      this.add.image(island.position.x + 36, island.position.y + 8, "px_lighthouse_small").setScale(1.4).setDepth(9);
      this.add
        .text(island.position.x, island.position.y + island.radius * 0.7, island.name.toUpperCase(), {
          fontFamily: PX_FONT,
          fontSize: FONT.body,
          fontStyle: "bold",
          color: "#f8fafc",
        })
        .setOrigin(0.5)
        .setDepth(10);
    }
  }

  private spawnPickups(): void {
    const session = runtime.requireSession();
    const collected = session.snapshot.rumors.collectedIds;
    for (const rumor of allRumors()) {
      if (rumor.source !== "bottle" || collected.includes(rumor.id)) continue;
      const island = getIsland(rumor.islandId);
      const sprite = this.add
        .image(island.position.x + 160, island.position.y + 140, "px_rumor_bottle")
        .setScale(2.2)
        .setDepth(18);
      this.pickups.push({ sprite, kind: "bottle", rumorId: rumor.id });
    }
    for (const island of ISLANDS) {
      const crate = this.add
        .image(island.position.x - 180, island.position.y + 120, "px_crate")
        .setScale(2.4)
        .setDepth(18);
      this.pickups.push({ sprite: crate, kind: "crate", gold: 18 + island.tier * 8 });
    }
  }

  private wantedPatrols(): number {
    return 3 + Math.round(runtime.requireSession().heatState().patrolDensity * 5);
  }

  private spawnPatrols(): void {
    const count = this.wantedPatrols();
    for (let i = 0; i < count; i += 1) {
      const island = ISLANDS[i % ISLANDS.length]!;
      this.addPatrol(island.position.x + 280 + (i % 3) * 70, island.position.y - 220 - (i % 2) * 80);
    }
  }

  private addPatrol(x: number, y: number, hunter = false): void {
    const bounty = hunter || Math.random() < runtime.requireSession().heatState().bountyHunterChance;
    const sprite = this.add.image(x, y, "px_armada_ironclad").setScale(bounty ? 2.3 : 2).setDepth(22);
    if (bounty) sprite.setTint(0xff8899);
    const cone = this.add.graphics().setDepth(16);
    this.patrols.push({
      sprite,
      cone,
      x,
      y,
      heading: Math.PI,
      hp: bounty ? 70 : 46,
      state: "patrol",
      stateMs: 0,
      fireCd: 800,
      bounty,
      // Bounty hunters come looking for the captain.
      provoked: bounty,
      lastSeen: { x: this.ship?.x ?? x, y: this.ship?.y ?? y },
    });
  }

  /**
   * Heat changes the fleet while the captain sails: more ships sail in from out of
   * sight when Heat rises, and idle ships out of sight leave when it falls.
   */
  private syncPatrolCount(dt: number): void {
    this.patrolSyncMs -= dt;
    if (this.patrolSyncMs > 0) return;
    this.patrolSyncMs = PATROL_RESYNC_MS;
    const want = this.wantedPatrols();
    const cam = this.cameras.main.worldView;
    const offscreen = (x: number, y: number) => !Phaser.Geom.Rectangle.Contains(cam, x, y);
    // Bounty hunters: the price on the captain's head brings ships that hunt at any Heat.
    const hunters = this.patrols.filter((p) => p.bounty).length;
    if (hunters < seaHunterCount(runtime.requireSession().bountyTier())) {
      const angle = Math.random() * Math.PI * 2;
      const r = 820 + Math.random() * 200;
      const x = Phaser.Math.Clamp(this.ship.x + Math.cos(angle) * r, 80, 6320);
      const y = Phaser.Math.Clamp(this.ship.y + Math.sin(angle) * r, 80, 6320);
      if (offscreen(x, y)) {
        this.addPatrol(x, y, true);
        runtime.huntersSighted = true;
      }
      return;
    }
    if (this.patrols.length < want) {
      const angle = Math.random() * Math.PI * 2;
      const r = 760 + Math.random() * 160;
      const x = Phaser.Math.Clamp(this.ship.x + Math.cos(angle) * r, 80, 6320);
      const y = Phaser.Math.Clamp(this.ship.y + Math.sin(angle) * r, 80, 6320);
      if (offscreen(x, y)) this.addPatrol(x, y);
    } else if (this.patrols.length > want) {
      // A ship the captain has fired on stays to fight; only calm, unhurt patrols sail off.
      const leaving = this.patrols.find((p) => p.state === "patrol" && !p.provoked && !p.bounty && offscreen(p.x, p.y));
      if (leaving) {
        leaving.sprite.destroy();
        leaving.cone.destroy();
        this.patrols = this.patrols.filter((p) => p !== leaving);
      }
    }
  }

  private steer(axisX: number, axisY: number, dt: number): void {
    const dashMul = this.dashMs > 0 ? 1.35 : 1;
    const stealthMul = this.stealthMs > 0 ? 1.08 : 1;
    const next = applyShipSteer(
      { heading: this.heading, vx: this.vx, vy: this.vy },
      axisX,
      axisY,
      dt,
      dashMul,
      stealthMul,
      runtime.requireSession().derivedStats().sailSpeed,
    );
    this.heading = next.heading;
    this.vx = next.vx;
    this.vy = next.vy;
  }

  private integrate(dt: number): void {
    const session = runtime.requireSession();
    this.dashMs = Math.max(0, this.dashMs - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.cannonCd = Math.max(0, this.cannonCd - dt);
    this.stealthMs = Math.max(0, this.stealthMs - dt);
    this.cinderMs = Math.max(0, this.cinderMs - dt);
    const x = Phaser.Math.Clamp(this.ship.x + this.vx * (dt / 1000), 40, 6360);
    const y = Phaser.Math.Clamp(this.ship.y + this.vy * (dt / 1000), 40, 6360);
    this.ship.setPosition(x, y);
    this.ship.setRotation(this.heading + Math.PI / 2);
    session.moveShip({ x, y }, this.heading, dt);
    if (Math.hypot(this.vx, this.vy) > 0.4 && this.wake.length < 18) {
      const puff = this.add.image(x, y, "px_wave_crest").setScale(2).setDepth(12).setAlpha(0.7);
      this.wake.push(puff);
    }
    for (const puff of this.wake) {
      puff.alpha -= WAKE_FADE_PER_SEC * (dt / 1000);
    }
    this.wake = this.wake.filter((puff) => {
      if (puff.alpha <= 0) {
        puff.destroy();
        return false;
      }
      return true;
    });
    this.ship.setAlpha(this.stealthMs > 0 ? 0.45 : 1);
  }

  private tryDash(): void {
    if (this.dashCd > 0) return;
    this.dashMs = 280;
    this.dashCd = 1100;
    this.vx += Math.cos(this.heading) * SEA_DASH_IMPULSE;
    this.vy += Math.sin(this.heading) * SEA_DASH_IMPULSE;
    runtime.requireSession().grantInvulnerability(320);
    soundEngine.sfx("dash");
  }

  private fireCannons(): void {
    if (this.cannonCd > 0) return;
    this.cannonCd = 420;
    const left = this.heading + Math.PI / 2;
    const right = this.heading - Math.PI / 2;
    const damage = runtime.requireSession().derivedStats().cannonDamage;
    this.spawnShot(left, true, damage);
    this.spawnShot(right, true, damage);
    soundEngine.sfx("cannon");
  }

  private spawnShot(angle: number, fromPlayer: boolean, damage: number): void {
    const sprite = this.add.image(this.ship.x, this.ship.y, "px_cannonball").setScale(2).setDepth(28);
    if (!fromPlayer) sprite.setPosition(this.ship.x, this.ship.y);
    this.shots.push({
      sprite,
      vx: Math.cos(angle) * PLAYER_SHOT_SPEED,
      vy: Math.sin(angle) * PLAYER_SHOT_SPEED,
      life: 900,
      fromPlayer,
      damage,
    });
  }

  private fireEcho(): void {
    const session = runtime.requireSession();
    const artId = session.snapshot.echo.sockets[0];
    if (!artId || !session.canFireEcho(artId)) return;
    const effect = session.tryFireEchoArt(artId);
    if (!effect) return;
    this.applySeaEcho(artId, effect.damage, effect.radius, effect.durationMs);
  }

  private applySeaEcho(artId: EchoArtId, damage: number, radius: number, durationMs: number): void {
    if (artId === "tempest-blade") {
      soundEngine.sfx("tempest");
      this.vx += Math.cos(this.heading) * SEA_TEMPEST_IMPULSE;
      this.vy += Math.sin(this.heading) * SEA_TEMPEST_IMPULSE;
      this.add.image(this.ship.x, this.ship.y, "px_tempest_arc").setScale(2.4).setDepth(32).setRotation(this.heading);
      this.damagePatrolsInRadius(radius + 20, damage);
    } else if (artId === "cinderwake") {
      soundEngine.sfx("cinder");
      this.cinderMs = durationMs;
    } else if (artId === "tidebreaker") {
      soundEngine.sfx("tide");
      this.spawnShot(this.heading, true, damage);
      this.damagePatrolsInRadius(radius, damage);
      for (const patrol of this.patrols) {
        if (distance({ x: patrol.x, y: patrol.y }, { x: this.ship.x, y: this.ship.y }) < radius) {
          patrol.heading += 1.2;
        }
      }
    } else {
      soundEngine.sfx("shadow");
      this.stealthMs = durationMs;
      runtime.requireSession().grantInvulnerability(durationMs);
    }
  }

  private damagePatrolsInRadius(radius: number, damage: number): void {
    for (const patrol of this.patrols) {
      if (distance({ x: patrol.x, y: patrol.y }, { x: this.ship.x, y: this.ship.y }) <= radius) {
        patrol.hp -= damage;
        this.provoke(patrol);
      }
    }
    this.sinkDeadPatrols();
  }

  /** A patrol that was fired on hunts the captain and reports the attack. */
  private provoke(patrol: Patrol): void {
    patrol.provoked = true;
    patrol.state = "chase";
    patrol.lastSeen = { x: this.ship.x, y: this.ship.y };
    runtime.requireSession().reportCrime("assault", true);
  }

  /** Sinking an Armada ship is a major crime: Heat rises every time. */
  private sinkDeadPatrols(): void {
    const session = runtime.requireSession();
    this.patrols = this.patrols.filter((patrol) => {
      if (patrol.hp > 0) return true;
      patrol.sprite.destroy();
      patrol.cone.destroy();
      session.addGold(patrol.bounty ? 40 : 22);
      session.reportCrime("major", true);
      session.noteArmadaLoss("shipSunk");
      session.chargeEquippedArts();
      soundEngine.sfx("coin");
      return false;
    });
  }

  private updatePatrols(dt: number): void {
    const session = runtime.requireSession();
    const heat = session.snapshot.heat;
    const range = seaSightRange(heat);
    let seen = false;
    for (const patrol of this.patrols) {
      const dist = distance({ x: patrol.x, y: patrol.y }, { x: this.ship.x, y: this.ship.y });
      const angleToPlayer = Math.atan2(this.ship.y - patrol.y, this.ship.x - patrol.x);
      const facing = Math.abs(Phaser.Math.Angle.Wrap(angleToPlayer - patrol.heading));
      // An honest ship at Heat 0 is left alone unless it fired on this patrol.
      const hunts = heat > 0 || patrol.provoked;
      const visible = this.stealthMs <= 0;
      const spots = hunts && visible && (dist < SEA_CLOSE_NOTICE || (dist < range && facing < SEA_SIGHT_HALF_ANGLE));
      const keeps = hunts && visible && dist < range + SEA_LOSE_MARGIN;
      if (spots || (patrol.state === "chase" && keeps)) {
        patrol.state = "chase";
        patrol.lastSeen = { x: this.ship.x, y: this.ship.y };
        seen = true;
      } else if (patrol.state === "chase") {
        // Lost sight: sail to where the ship was last seen, look around, then give up.
        patrol.state = "search";
        patrol.stateMs = SEA_SEARCH_MS;
      } else if (patrol.state === "search") {
        patrol.stateMs -= dt;
        if (patrol.stateMs <= 0) patrol.state = "patrol";
      }

      if (patrol.state === "search") {
        const toLast = Math.atan2(patrol.lastSeen.y - patrol.y, patrol.lastSeen.x - patrol.x);
        if (distance(patrol, patrol.lastSeen) > 40) {
          patrol.heading = toLast;
          patrol.x += Math.cos(toLast) * SEA_PATROL_CRUISE_SPEED * 1.4 * (dt / 1000);
          patrol.y += Math.sin(toLast) * SEA_PATROL_CRUISE_SPEED * 1.4 * (dt / 1000);
        } else {
          patrol.heading += SEA_PATROL_TURN_RATE * 2 * (dt / 1000);
        }
      } else if (patrol.state === "chase") {
        // Close to gun range, then circle at a standoff instead of sitting on the ship,
        // where neither side's broadside could line up.
        if (dist > SEA_STANDOFF) {
          patrol.heading = angleToPlayer;
          const chase = SEA_PATROL_CHASE_SPEED * (patrol.bounty ? 1.09 : 1);
          patrol.x += Math.cos(patrol.heading) * chase * (dt / 1000);
          patrol.y += Math.sin(patrol.heading) * chase * (dt / 1000);
        } else {
          patrol.heading = angleToPlayer + Math.PI / 2;
          patrol.x += Math.cos(patrol.heading) * SEA_PATROL_CRUISE_SPEED * (dt / 1000);
          patrol.y += Math.sin(patrol.heading) * SEA_PATROL_CRUISE_SPEED * (dt / 1000);
        }
        patrol.fireCd -= dt;
        if (patrol.fireCd <= 0 && dist < 240) {
          patrol.fireCd = patrol.bounty ? 900 : 1300;
          const ball = this.add.image(patrol.x, patrol.y, "px_cannonball").setScale(2).setDepth(28);
          this.shots.push({
            sprite: ball,
            vx: Math.cos(angleToPlayer) * ENEMY_SHOT_SPEED,
            vy: Math.sin(angleToPlayer) * ENEMY_SHOT_SPEED,
            life: 1000,
            fromPlayer: false,
            damage: 1,
          });
          soundEngine.sfx("cannon");
        }
      } else if (patrol.bounty) {
        // Bounty hunters have the captain's scent: they bear down on the ship's rough position.
        patrol.heading = Phaser.Math.Angle.RotateTo(patrol.heading, angleToPlayer, SEA_PATROL_TURN_RATE * 1.6 * (dt / 1000));
        patrol.x += Math.cos(patrol.heading) * SEA_PATROL_CRUISE_SPEED * 1.25 * (dt / 1000);
        patrol.y += Math.sin(patrol.heading) * SEA_PATROL_CRUISE_SPEED * 1.25 * (dt / 1000);
      } else {
        patrol.heading += SEA_PATROL_TURN_RATE * (dt / 1000);
        patrol.x += Math.cos(patrol.heading) * SEA_PATROL_CRUISE_SPEED * (dt / 1000);
        patrol.y += Math.sin(patrol.heading) * SEA_PATROL_CRUISE_SPEED * (dt / 1000);
      }

      if (this.cinderMs > 0 && dist < 70) {
        patrol.hp -= 0.08 * dt;
        this.provoke(patrol);
      }

      patrol.sprite.setPosition(patrol.x, patrol.y).setRotation(patrol.heading + Math.PI / 2);
      patrol.cone.clear();
      const coneColor = patrol.state === "chase" ? 0xf24452 : patrol.state === "search" ? 0xf59e0b : 0xf2d179;
      patrol.cone.fillStyle(coneColor, 0.16);
      patrol.cone.slice(patrol.x, patrol.y, range, patrol.heading - SEA_SIGHT_HALF_ANGLE, patrol.heading + SEA_SIGHT_HALF_ANGLE, false);
      patrol.cone.fillPath();

      if (patrol.state === "chase" && dist < 36 && this.dashMs <= 0 && session.damagePlayer(1)) {
        this.hullIFrames();
      }
    }
    session.noteHeatSight(seen);
    this.sinkDeadPatrols();
  }

  /** Each Hull level lengthens the safe window after a hit at sea. */
  private hullIFrames(): void {
    const session = runtime.requireSession();
    session.extendInvulnerability(BASE_IFRAMES_MS + session.snapshot.upgrades.hull * HULL_IFRAMES_PER_LEVEL_MS);
  }

  private updateShots(dt: number): void {
    const session = runtime.requireSession();
    this.shots = this.shots.filter((shot) => {
      shot.life -= dt;
      shot.sprite.x += shot.vx * (dt / 1000);
      shot.sprite.y += shot.vy * (dt / 1000);
      if (shot.fromPlayer) {
        for (const patrol of this.patrols) {
          if (distance({ x: shot.sprite.x, y: shot.sprite.y }, { x: patrol.x, y: patrol.y }) < 28) {
            patrol.hp -= shot.damage;
            this.provoke(patrol);
            soundEngine.sfx("hit");
            this.add.image(shot.sprite.x, shot.sprite.y, "px_splash").setScale(2).setDepth(29);
            shot.sprite.destroy();
            return false;
          }
        }
      } else if (distance({ x: shot.sprite.x, y: shot.sprite.y }, { x: this.ship.x, y: this.ship.y }) < 26) {
        if (session.damagePlayer(1)) {
          this.hullIFrames();
          soundEngine.sfx("hit");
          this.cameras.main.shake(80, 0.004);
        }
        shot.sprite.destroy();
        return false;
      }
      if (shot.life <= 0) {
        shot.sprite.destroy();
        return false;
      }
      return true;
    });
  }

  private updatePickups(): void {
    const session = runtime.requireSession();
    this.pickups = this.pickups.filter((pickup) => {
      if (distance({ x: pickup.sprite.x, y: pickup.sprite.y }, { x: this.ship.x, y: this.ship.y }) > 40) {
        return true;
      }
      if (pickup.kind === "bottle" && pickup.rumorId) {
        session.collectRumorSafe(pickup.rumorId);
        soundEngine.sfx("bottle");
      } else if (pickup.kind === "crate") {
        session.addGold(pickup.gold ?? 16);
        soundEngine.sfx("chest");
      } else {
        session.healHearts(1);
        soundEngine.sfx("coin");
      }
      pickup.sprite.destroy();
      return false;
    });
  }

  private createSeaMist(): void {
    if (this.textures.exists(SEA_FOG_VIEW_KEY)) this.textures.remove(SEA_FOG_VIEW_KEY);
    const fogTexture = this.textures.createCanvas(SEA_FOG_VIEW_KEY, SEA_FOG_VIEW_WIDTH, SEA_FOG_VIEW_HEIGHT);
    fogTexture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.add.image(0, 0, SEA_FOG_VIEW_KEY).setOrigin(0).setScrollFactor(0).setDepth(37).setScale(2);
    this.fogPixels = fogTexture?.getContext().createImageData(SEA_FOG_VIEW_WIDTH, SEA_FOG_VIEW_HEIGHT) ?? null;
    const fogPad = 80;
    const fogW = SEA_FOG_VIEW_WIDTH + fogPad * 2;
    const fogH = SEA_FOG_VIEW_HEIGHT + fogPad * 2;
    this.fogMask = new Uint8Array(fogW * fogH);
    this.fogDistRevealed = new Float32Array(fogW * fogH);
    this.fogDistClear = new Float32Array(fogW * fogH);
    for (let i = 0; i < 96; i += 1) {
      this.mistBanks.push(this.add.image(0, 0, SEA_MIST_EDGE_KEYS[i % SEA_MIST_EDGE_KEYS.length] ?? SEA_MIST_EDGE_KEYS[0]).setDepth(39).setAlpha(0));
    }
    for (let i = 0; i < 28; i += 1) {
      this.mistWisps.push(this.add.image(0, 0, SEA_MIST_EDGE_KEYS[i % SEA_MIST_EDGE_KEYS.length] ?? SEA_MIST_EDGE_KEYS[0]).setDepth(40).setAlpha(0));
    }
    for (let i = 0; i < 14; i += 1) {
      this.seaGlints.push(this.add.image(0, 0, SEA_GLINT_KEY).setDepth(3).setAlpha(0).setScale(2));
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.fogPixels = null;
      this.fogMask = null;
      this.fogDistRevealed = null;
      this.fogDistClear = null;
      this.mistBanks = [];
      this.mistWisps = [];
      this.seaGlints = [];
    });
  }

  private updateFog(time: number): void {
    if (!this.sys.isActive()) return;
    const session = runtime.requireSession();
    const fog = session.fogOfWar;
    const vision = deriveStats(session.snapshot.upgrades).visionRadius;
    const cam = this.cameras.main;
    const revealCount = fog.revealedCount();
    const dirty =
      revealCount !== this.fogRevealCount ||
      Math.hypot(cam.scrollX - this.fogScrollX, cam.scrollY - this.fogScrollY) > 8 ||
      Math.hypot(this.ship.x - this.fogShipX, this.ship.y - this.fogShipY) > 8;
    if (dirty) {
      this.redrawMistBanks(fog, cam, vision);
      this.fogScrollX = cam.scrollX;
      this.fogScrollY = cam.scrollY;
      this.fogShipX = this.ship.x;
      this.fogShipY = this.ship.y;
      this.fogRevealCount = revealCount;
    }
    this.updateMistWisps(time, fog, cam, vision);
    this.updateSeaGlints(time, fog, cam);
  }

  private redrawMistBanks(
    fog: {
      cellWidth: number;
      cellHeight: number;
      gridSize: number;
      cellCenter(cx: number, cy: number): { x: number; y: number };
      isRevealedCell(cx: number, cy: number): boolean;
    },
    cam: Phaser.Cameras.Scene2D.Camera,
    vision: number,
  ): void {
    const minCx = Math.max(0, Math.floor(cam.scrollX / fog.cellWidth) - 2);
    const maxCx = Math.min(fog.gridSize - 1, Math.ceil((cam.scrollX + cam.width) / fog.cellWidth) + 2);
    const minCy = Math.max(0, Math.floor(cam.scrollY / fog.cellHeight) - 2);
    const maxCy = Math.min(fog.gridSize - 1, Math.ceil((cam.scrollY + cam.height) / fog.cellHeight) + 2);
    this.paintFogView(fog, cam, vision);
    let used = 0;
    for (let cy = minCy; cy <= maxCy && used < this.mistBanks.length; cy += 1) {
      for (let cx = minCx; cx <= maxCx && used < this.mistBanks.length; cx += 1) {
        const revealed = fog.isRevealedCell(cx, cy);
        const edge = revealed ? this.cellTouchesFog(fog, cx, cy) : this.cellTouchesClear(fog, cx, cy);
        if (!edge) continue;
        const center = fog.cellCenter(cx, cy);
        const hash = fogCellHash(cx, cy);
        const stamp = mistStamp(
          {
            revealed,
            nearFog: true,
            distToShip: Math.hypot(center.x - this.ship.x, center.y - this.ship.y),
            visionRadius: vision,
            distToRevealEdge: fog.cellWidth * 0.55,
            cellSize: fog.cellWidth,
          },
          hash,
        );
        if (!stamp) continue;
        const bank = this.mistBanks[used];
        used += 1;
        if (!bank) continue;
        const pull = revealed ? -1 : 1;
        bank.setTexture(SEA_MIST_EDGE_KEYS[hash % SEA_MIST_EDGE_KEYS.length] ?? SEA_MIST_EDGE_KEYS[0]);
        bank.setPosition(
          center.x + pull * 10 + ((hash & 255) / 255 - 0.5) * 16,
          center.y + pull * 6 + (((hash >>> 8) & 255) / 255 - 0.5) * 16,
        );
        bank.setScale(stamp.scale * 1.35);
        bank.setAlpha(Math.min(0.62, stamp.alpha * 0.72));
        bank.setRotation(((hash >>> 4) & 255) / 255 * Math.PI);
      }
    }
    const spacing = 168;
    for (let y = cam.scrollY - spacing; y <= cam.scrollY + cam.height + spacing && used < this.mistBanks.length; y += spacing) {
      for (let x = cam.scrollX - spacing; x <= cam.scrollX + cam.width + spacing && used < this.mistBanks.length; x += spacing) {
        const hash = fogCellHash(Math.floor(x / 40), Math.floor(y / 40));
        const px = x + ((hash & 255) / 255 - 0.5) * 36;
        const py = y + (((hash >>> 8) & 255) / 255 - 0.5) * 36;
        const cx = Math.floor(px / fog.cellWidth);
        const cy = Math.floor(py / fog.cellHeight);
        if (fog.isRevealedCell(cx, cy) || this.cellTouchesClear(fog, cx, cy)) continue;
        if (Math.hypot(px - this.ship.x, py - this.ship.y) < vision * 1.2) continue;
        const bank = this.mistBanks[used];
        used += 1;
        if (!bank) continue;
        bank.setTexture(SEA_MIST_KEYS[hash % SEA_MIST_KEYS.length] ?? SEA_MIST_KEYS[0]);
        bank.setPosition(px, py);
        bank.setScale(2.2 + ((hash >>> 16) & 255) / 255 * 0.45);
        bank.setAlpha(0.16 + ((hash >>> 12) & 255) / 255 * 0.1);
        bank.setRotation(((hash >>> 5) & 255) / 255 * Math.PI);
      }
    }
    for (let i = used; i < this.mistBanks.length; i += 1) {
      this.mistBanks[i]?.setAlpha(0);
    }
  }

  private paintFogView(
    fog: {
      cellWidth: number;
      cellHeight: number;
      gridSize: number;
      cellCenter(cx: number, cy: number): { x: number; y: number };
      isRevealedCell(cx: number, cy: number): boolean;
    },
    cam: Phaser.Cameras.Scene2D.Camera,
    vision: number,
  ): void {
    const texture = this.textures.get(SEA_FOG_VIEW_KEY);
    if (!(texture instanceof Phaser.Textures.CanvasTexture) || !this.fogPixels) return;
    const pixels = this.fogPixels.data;
    const mask = this.fogMask;
    const distRevealed = this.fogDistRevealed;
    const distClear = this.fogDistClear;
    if (!mask || !distRevealed || !distClear) return;
    const stepX = cam.width / SEA_FOG_VIEW_WIDTH;
    const stepY = cam.height / SEA_FOG_VIEW_HEIGHT;
    const step = (stepX + stepY) * 0.5;
    const pad = 80;
    const width = SEA_FOG_VIEW_WIDTH + pad * 2;
    const height = SEA_FOG_VIEW_HEIGHT + pad * 2;
    for (let y = 0; y < height; y += 1) {
      const wy = cam.scrollY + (y - pad + 0.5) * stepY;
      const cy = Math.max(0, Math.min(fog.gridSize - 1, Math.floor(wy / fog.cellHeight)));
      for (let x = 0; x < width; x += 1) {
        const wx = cam.scrollX + (x - pad + 0.5) * stepX;
        const cx = Math.max(0, Math.min(fog.gridSize - 1, Math.floor(wx / fog.cellWidth)));
        mask[y * width + x] = fog.isRevealedCell(cx, cy) ? 1 : 0;
      }
    }
    chamferDistance(mask, width, height, distRevealed, true);
    chamferDistance(mask, width, height, distClear, false);
    for (let y = 0; y < SEA_FOG_VIEW_HEIGHT; y += 1) {
      const wy = cam.scrollY + (y + 0.5) * stepY;
      for (let x = 0; x < SEA_FOG_VIEW_WIDTH; x += 1) {
        const wx = cam.scrollX + (x + 0.5) * stepX;
        const src = (y + pad) * width + (x + pad);
        const density = mistFieldDensity(
          (distRevealed[src] ?? 0) * step,
          (distClear[src] ?? 0) * step,
          Math.hypot(wx - this.ship.x, wy - this.ship.y),
          vision,
          fog.cellWidth,
        );
        const color = fogViewColor(density, bayer8(x, y));
        const i = (y * SEA_FOG_VIEW_WIDTH + x) * 4;
        pixels[i] = color[0];
        pixels[i + 1] = color[1];
        pixels[i + 2] = color[2];
        pixels[i + 3] = color[3];
      }
    }
    const ctx = texture.getContext();
    ctx.putImageData(this.fogPixels, 0, 0);
    texture.refresh();
  }

  private updateMistWisps(
    time: number,
    fog: {
      cellWidth: number;
      cellHeight: number;
      gridSize: number;
      cellCenter(cx: number, cy: number): { x: number; y: number };
      isRevealedCell(cx: number, cy: number): boolean;
    },
    cam: Phaser.Cameras.Scene2D.Camera,
    vision: number,
  ): void {
    const minCx = Math.max(0, Math.floor(cam.scrollX / fog.cellWidth) - 1);
    const maxCx = Math.min(fog.gridSize - 1, Math.ceil((cam.scrollX + cam.width) / fog.cellWidth) + 1);
    const minCy = Math.max(0, Math.floor(cam.scrollY / fog.cellHeight) - 1);
    const maxCy = Math.min(fog.gridSize - 1, Math.ceil((cam.scrollY + cam.height) / fog.cellHeight) + 1);
    let used = 0;
    for (let cy = minCy; cy <= maxCy && used < this.mistWisps.length; cy += 1) {
      for (let cx = minCx; cx <= maxCx && used < this.mistWisps.length; cx += 1) {
        const revealed = fog.isRevealedCell(cx, cy);
        const edge = revealed ? this.cellTouchesFog(fog, cx, cy) : this.cellTouchesClear(fog, cx, cy);
        if (!edge || ((cx * 3 + cy) & 1) === 1) continue;
        const center = fog.cellCenter(cx, cy);
        const hash = fogCellHash(cx, cy);
        const distToShip = Math.hypot(center.x - this.ship.x, center.y - this.ship.y);
        const stamp = mistStamp(
          {
            revealed,
            nearFog: true,
            distToShip,
            visionRadius: vision,
            distToRevealEdge: fog.cellWidth * 0.6,
            cellSize: fog.cellWidth,
          },
          hash,
        );
        const wisp = this.mistWisps[used];
        used += 1;
        if (!wisp || !stamp) continue;
        const phase = time / 1000 + (hash & 255) / 40;
        wisp.setTexture(SEA_MIST_EDGE_KEYS[hash % SEA_MIST_EDGE_KEYS.length] ?? SEA_MIST_EDGE_KEYS[0]);
        wisp.setPosition(center.x + Math.sin(phase) * 6, center.y + Math.cos(phase * 0.83) * 6);
        wisp.setScale(stamp.scale * 1.05);
        wisp.setAlpha(Math.min(0.7, Math.max(0.28, stamp.alpha * 0.65)));
        wisp.setRotation(((hash >>> 6) & 255) / 255 * Math.PI);
      }
    }
    for (let i = used; i < this.mistWisps.length; i += 1) {
      this.mistWisps[i]?.setAlpha(0);
    }
  }

  private cellTouchesClear(fog: { isRevealedCell(cx: number, cy: number): boolean }, cx: number, cy: number): boolean {
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        if (ox === 0 && oy === 0) continue;
        if (fog.isRevealedCell(cx + ox, cy + oy)) return true;
      }
    }
    return false;
  }

  private cellTouchesFog(fog: { gridSize: number; isRevealedCell(cx: number, cy: number): boolean }, cx: number, cy: number): boolean {
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        if (ox === 0 && oy === 0) continue;
        if (!fog.isRevealedCell(cx + ox, cy + oy)) return true;
      }
    }
    return false;
  }

  private updateSeaGlints(
    time: number,
    fog: { isRevealedAt(position: { x: number; y: number }): boolean },
    cam: Phaser.Cameras.Scene2D.Camera,
  ): void {
    for (let i = 0; i < this.seaGlints.length; i += 1) {
      const glint = this.seaGlints[i];
      if (!glint) continue;
      const phase = time / 700 + i * 1.7;
      const x = cam.scrollX + 80 + ((i * 173) % Math.max(120, cam.width - 160));
      const y = cam.scrollY + 90 + ((i * 97) % Math.max(80, cam.height - 180));
      const revealed = fog.isRevealedAt({ x, y });
      glint.setPosition(x + Math.sin(phase) * 6, y + Math.cos(phase * 0.7) * 3);
      glint.setAlpha(revealed ? 0.18 + (Math.sin(phase * 1.4) + 1) * 0.16 : 0);
    }
  }

  private updateDockPrompt(): void {
    const dock = dockableIslandAt(this.ship.x, this.ship.y);
    this.dockTarget = dock?.id ?? null;
  }

  private renderHud(delta: number): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    const near = this.dockTarget ? getIsland(this.dockTarget) : null;
    const objective = readSeaObjective(snap, { x: this.ship.x, y: this.ship.y });
    this.compassNeedleRad = lerpAngle(this.compassNeedleRad, objective.bearingRad, 1 - Math.exp(-7 * (delta / 1000)));
    this.hud.render({
      mode: "sea",
      locationLabel: objective.banner,
      hideTouch: runtime.overlay !== "none",
      interactPrompt: runtime.overlay === "none" && near ? "DOCK" : null,
      windglass: session.windglass(),
      seaHud: {
        objectiveBanner: objective.banner,
        compassNeedleRad: this.compassNeedleRad,
        compassCue: objective.cue,
        dockReady: objective.dockReady,
      },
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

  private inspect() {
    return {
      player: { x: this.ship.x, y: this.ship.y },
      ship: { x: this.ship.x, y: this.ship.y },
      joystick: this.controls.visual(),
      compassNeedleRad: this.compassNeedleRad,
      objectiveBanner: readSeaObjective(runtime.requireSession().snapshot, { x: this.ship.x, y: this.ship.y }).banner,
      colliders: [],
      water: [],
      interactTarget: this.dockTarget,
      hudTop: this.hud.hudTop(),
      chestsRemaining: 0,
      guardsAlive: 0,
      bossHp: 0,
      bossPhase: 0,
      bossDefeated: false,
      dashReady: this.dashCd <= 0,
      patrolCount: this.patrols.length,
      marinesChasing: this.patrols.filter((p) => p.state === "chase").length,
      heatPhase: runtime.requireSession().heatPhase(),
      patrolHp: this.patrols[0]?.hp ?? 0,
      ui: [...HUD_UI],
      swingActive: false,
      lastDamage: 0,
      lootPopup: null,
      echoCooldown: 0,
      ...runtime.sessionFields(),
    };
  }

  private dock(islandId: IslandId): void {
    const session = runtime.requireSession();
    const island = getIsland(islandId);
    session.setMode("foot");
    session.setPlayerPose(island.position, 0);
    if (session.snapshot.claimedIslandIds.includes(islandId) && session.layLow()) {
      runtime.islandNotice = "LYING LOW · HEAT -1";
    }
    runtime.pendingIsland = islandId;
    void session.autosave();
    this.scene.start("island");
  }

  private bindDebug(): void {
    runtime.debugActions = {
      teleportNear: (islandId) => {
        const island = getIsland(islandId);
        this.ship.setPosition(island.position.x, island.position.y + island.dockingRadius - 10);
        this.vx = 0;
        this.vy = 0;
      },
      dock: (islandId) => this.dock(islandId ?? this.dockTarget ?? "lantern-quay"),
      fireCannon: () => {
        this.queuedCannon = true;
      },
      fireEcho: () => {
        this.queuedEcho = true;
      },
      dash: () => {
        this.queuedDash = true;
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
        const session = runtime.requireSession();
        session.undockToSea(session.snapshot.player.position, session.snapshot.player.heading);
        this.scene.restart();
      },
      shipwreck: () => {
        runtime.requireSession().forceShipwreck();
      },
      grantGold: (amount) => runtime.requireSession().addGold(amount),
      healFull: () => runtime.requireSession().healFull(),
      grantInvulnerability: (durationMs) => runtime.requireSession().grantInvulnerability(durationMs),
      setHeat: (heat) => runtime.requireSession().setHeat(heat),
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      placeAt: (x, y) => {
        this.ship.setPosition(x, y);
        this.vx = 0;
        this.vy = 0;
      },
      teleportToBottle: () => {
        const bottle = this.pickups.find((pickup) => pickup.kind === "bottle");
        if (!bottle) return;
        this.ship.setPosition(bottle.sprite.x, bottle.sprite.y);
        this.vx = 0;
        this.vy = 0;
      },
      placeNearPatrol: () => {
        const patrol = this.patrols[0];
        if (!patrol) return;
        this.ship.setPosition(patrol.x - 50, patrol.y);
        this.vx = 0;
        this.vy = 0;
      },
      defeatNearestPatrol: () => {
        const patrol = this.patrols[0];
        if (!patrol) return;
        patrol.hp = 0;
      },
      placeForBroadside: () => {
        const patrol = this.patrols[0];
        if (!patrol) return;
        patrol.state = "patrol";
        patrol.heading = Math.PI;
        this.heading = 0;
        this.ship.setPosition(patrol.x, patrol.y + 48);
        this.ship.setRotation(this.heading + Math.PI / 2);
        this.vx = 0;
        this.vy = 0;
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

function chamferDistance(
  mask: Uint8Array,
  width: number,
  height: number,
  out: Float32Array,
  towardSet: boolean,
): void {
  const inf = 1e6;
  for (let i = 0; i < mask.length; i += 1) {
    const inside = (mask[i] ?? 0) > 0;
    out[i] = inside === towardSet ? 0 : inf;
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      let dist = out[i] ?? inf;
      if (x > 0) dist = Math.min(dist, (out[i - 1] ?? inf) + 1);
      if (y > 0) dist = Math.min(dist, (out[i - width] ?? inf) + 1);
      if (x > 0 && y > 0) dist = Math.min(dist, (out[i - width - 1] ?? inf) + 1.4142);
      if (x + 1 < width && y > 0) dist = Math.min(dist, (out[i - width + 1] ?? inf) + 1.4142);
      out[i] = dist;
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const i = y * width + x;
      let dist = out[i] ?? inf;
      if (x + 1 < width) dist = Math.min(dist, (out[i + 1] ?? inf) + 1);
      if (y + 1 < height) dist = Math.min(dist, (out[i + width] ?? inf) + 1);
      if (x + 1 < width && y + 1 < height) dist = Math.min(dist, (out[i + width + 1] ?? inf) + 1.4142);
      if (x > 0 && y + 1 < height) dist = Math.min(dist, (out[i + width - 1] ?? inf) + 1.4142);
      out[i] = dist;
    }
  }
}

function fogCellHash(cx: number, cy: number): number {
  let n = Math.imul(cx + 1, 374761393) ^ Math.imul(cy + 1, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

import Phaser from "phaser";
import { claimIsland } from "../core/beacons";
import {
  AUTO_BROADSIDE_RANGE,
  FORT_VAULT_GOLD,
  GUST_COOLDOWN_MS,
  GUST_DASH_MS,
  GUST_DASH_MULT,
  HEAVY_SALVO_RANGE,
  OUTPOST_REPAIR_COST,
  TURN_RATE,
  damageFeed,
  fortCaptured,
  gustCooldownRatio,
  gustReady,
  headingFromInput,
  inBroadsideArc,
  magnetPull,
  objectiveLabel,
  steerToward,
} from "../core/combat";
import { CARGO_CAPACITY, HOME_PORT_RADIUS, WORLD_RADIUS } from "../core/constants";
import { bankRun, cargoTrim, createRun, isSunk, sinkRun } from "../core/economy";
import { seasonFromDate } from "../core/season";
import { saveProfile } from "../core/storage";
import type { CaptainProfile, Island, RunState, World } from "../core/types";
import { ZONE_NAMES } from "../core/types";
import { platingStats, wingStats } from "../core/upgrades";
import { generateWorld, islandInReach, nearestIsland } from "../core/world";
import { clampToWorld, dist, inHomePort, oceanColor, zoneAt, zoneNameAt } from "../core/zones";
import { harbor, harborBank, harborPlant, harborSink, seaLink } from "../net/harbor";
import { audio, unlockAudio } from "./audio";
import { bus, type DiscoveryPayload, type HudSnapshot } from "./eventBus";
import { drawOceanWaves } from "./mist";

interface Boat {
  handle: string;
  x: number;
  y: number;
  heading: number;
  speed: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  wake: { x: number; y: number }[];
  hull: number;
  gold: number;
  emote?: Phaser.GameObjects.Text;
  emoteUntil: number;
  shipKey: string;
}

interface NpcShip {
  id: string;
  kind: "raider" | "merchant";
  x: number;
  y: number;
  heading: number;
  hp: number;
  maxHp: number;
  gold: number;
  alive: boolean;
  fireAt: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  hpBar: Phaser.GameObjects.Graphics;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  enemy: boolean;
  source: string;
  sprite: Phaser.GameObjects.Image;
  life: number;
}

interface CoinDrop {
  x: number;
  y: number;
  gold: number;
  heart: boolean;
  sprite: Phaser.GameObjects.Image;
}

interface CrateActor {
  id: string;
  x: number;
  y: number;
  gold: number;
  alive: boolean;
  sprite: Phaser.GameObjects.Image;
}

interface RingActor {
  id: string;
  x: number;
  y: number;
  radius: number;
  readyAt: number;
  sprite: Phaser.GameObjects.Image;
}

interface TowerActor {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  fireAt: number;
  aimUntil: number;
  sprite: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Graphics;
}

interface FortActor {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  vaultGold: number;
  captured: boolean;
  sprite: Phaser.GameObjects.Image;
  flag: Phaser.GameObjects.Text;
  towers: TowerActor[];
}

interface DockActor {
  id: string;
  name: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

interface CoveActor {
  id: string;
  name: string;
  x: number;
  y: number;
  gold: number;
  smashed: boolean;
  sprite: Phaser.GameObjects.Image;
}

function hd(img: Phaser.GameObjects.Image, w: number, h: number): Phaser.GameObjects.Image {
  img.setDisplaySize(w, h);
  img.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return img;
}

export class OceanScene extends Phaser.Scene {
  profile!: CaptainProfile;
  run!: RunState;
  world!: World;
  player!: Boat;
  liveBoats: Boat[] = [];
  npcs: NpcShip[] = [];
  shots: Shot[] = [];
  coins: CoinDrop[] = [];
  crates: CrateActor[] = [];
  rings: RingActor[] = [];
  forts: FortActor[] = [];
  docks: DockActor[] = [];
  coves: CoveActor[] = [];
  lastSeaSend = 0;
  runDiscoveries: { island_id: string; island_name: string }[] = [];
  pvpSalvaged = 0;
  keys!: Record<string, Phaser.Input.Keyboard.Key>;
  joy = { x: 0, y: 0 };
  sailing = false;
  pausedModal = false;
  mapOpen = false;
  gustingUntil = 0;
  gustReadyAt = 0;
  invulnUntil = 0;
  lastHud = 0;
  lastAutoFire = 0;
  lastSalvo = 0;
  oceanGfx!: Phaser.GameObjects.Graphics;
  ribbonGfx!: Phaser.GameObjects.Graphics;
  combatGfx!: Phaser.GameObjects.Graphics;
  gustBar!: Phaser.GameObjects.Graphics;
  gustCone!: Phaser.GameObjects.Image;
  rippleSprites: Phaser.GameObjects.Image[] = [];
  islandSprites = new Map<string, Phaser.GameObjects.Container>();
  hazardSprites: Phaser.GameObjects.GameObject[] = [];
  portSprite!: Phaser.GameObjects.Container;
  islandLabels = new Map<string, Phaser.GameObjects.Text>();
  discoveryIsland: Island | null = null;
  weeklyGold = 0;
  waypointSeen = new Set<string>();
  mobile = false;
  sunkLock = false;
  combatFeed = "";
  combatFeedUntil = 0;
  damageFlashUntil = 0;
  nearbyDock: DockActor | null = null;
  windBoostUntil = 0;
  coveReefs: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("ocean");
  }

  init(data: { profile: CaptainProfile }): void {
    this.profile = data.profile;
  }

  create(): void {
    this.mobile = this.scale.width < 820 || window.matchMedia("(pointer: coarse)").matches;
    const season = seasonFromDate();
    this.world = generateWorld(season.seed, season);
    this.run = createRun(this.profile.upgrades);
    this.weeklyGold = this.profile.lifetimeBanked;

    this.oceanGfx = this.add.graphics().setDepth(0);
    this.ribbonGfx = this.add.graphics().setDepth(41);
    this.combatGfx = this.add.graphics().setDepth(19);
    this.gustBar = this.add.graphics().setDepth(24);
    this.gustCone = hd(this.add.image(0, 0, "gust-cone").setDepth(16).setAlpha(0), 54, 86);

    this.drawStaticWorld();
    this.spawnActionField();
    this.spawnPlayer();

    this.cameras.main.setBounds(-WORLD_RADIUS, -WORLD_RADIUS, WORLD_RADIUS * 2, WORLD_RADIUS * 2);
    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setZoom(this.mobile ? 1.08 : 1.18);
    this.cameras.main.setBackgroundColor(oceanColor(0, 0));

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error("Keyboard input missing");
    this.keys = keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT,E,F,M,Q") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      unlockAudio();
      if (!this.sailing || this.pausedModal) return;
      if (pointer.rightButtonDown()) return;
      this.tryBroadside();
    });
    this.input.keyboard?.on("keydown", () => unlockAudio());

    this.bindUi();
    this.exposeDebug();
    this.emitHud(true);
    bus.emit("screen", "port");
  }

  bindUi(): void {
    bus.on("ui:setSail", () => this.setSail());
    bus.on("ui:homePort", () => this.returnToPort(false));
    bus.on("ui:claim", () => this.tryClaim());
    bus.on("ui:keepSailing", () => {
      this.pausedModal = false;
      this.discoveryIsland = null;
      bus.emit("discovery", null);
    });
    bus.on("ui:gust", () => this.tryGust());
    bus.on("ui:broadside", () => this.tryBroadside());
    bus.on("ui:emote", (text) => {
      this.showEmote(this.player, text);
      seaLink.sendEmote(text);
    });
    bus.on("ui:toggleMap", () => {
      this.mapOpen = !this.mapOpen;
      this.emitHud(true);
    });
    bus.on("ui:joystick", (v) => {
      this.joy = v;
    });
    bus.on("ui:mute", () => {
      unlockAudio();
      audio.toggleMute();
      this.emitHud(true);
    });
    bus.on("ui:bankDock", () => this.bankAtDock());
    bus.on("ui:repairDock", () => this.repairAtDock());
    bus.on("ui:upgrade", () => {
      this.run.maxHull = platingStats(this.profile.upgrades.plating).maxHull;
      this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    });
    bus.on("profile", (profile) => {
      this.profile = profile;
      this.player.handle = profile.handle;
      this.player.label.setText(profile.handle);
      this.run.maxHull = platingStats(profile.upgrades.plating).maxHull;
      this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    });
    bus.on("harbor", () => {
      if (harbor.awake) seaLink.connect(this.profile.handle);
    });
    if (harbor.awake) seaLink.connect(this.profile.handle);
  }

  setSail(): void {
    unlockAudio();
    this.sailing = true;
    this.sunkLock = false;
    this.resetVoyageActors();
    const fort = this.world.forts[0];
    this.player.x = 36;
    this.player.y = 88;
    this.player.heading = fort
      ? Math.atan2(fort.y - this.player.y, fort.x - this.player.x)
      : Math.PI / 2;
    this.player.speed = 90;
    this.run = createRun(this.profile.upgrades);
    this.runDiscoveries = [];
    this.pvpSalvaged = 0;
    this.waypointSeen = new Set();
    this.gustReadyAt = 0;
    this.gustingUntil = 0;
    if (harbor.awake) seaLink.connect(this.profile.handle);
    bus.emit("screen", "sail");
    this.toast("Tradewinds fill the sails. Gold, raiders, and a fort lie just ahead!");
  }

  returnToPort(fromSink: boolean): void {
    if (!fromSink && this.run.unbankedGold > 0) {
      this.bankGold("Safe Harbor");
    } else {
      this.run = createRun(this.profile.upgrades);
    }
    this.sailing = false;
    this.player.x = 0;
    this.player.y = 40;
    bus.emit("screen", "port");
    this.emitHud(true);
  }

  bankGold(place: string): void {
    if (this.run.unbankedGold <= 0) return;
    const payload = {
      banked_gold: this.run.unbankedGold,
      islands_charted: this.run.islandsLooted.length,
      pvp_salvaged: this.pvpSalvaged,
      discoveries: [...this.runDiscoveries],
      waypoint_passes: [...this.waypointSeen],
    };
    const banked = bankRun(this.profile, this.run);
    this.profile = banked.profile;
    this.weeklyGold += banked.bankedNow;
    this.run = banked.run;
    this.run.hull = this.run.maxHull;
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    audio.play("bank");
    this.toast(`Banked ${banked.bankedNow} G at ${place}.`);
    void harborBank(this.profile, payload).then((next) => {
      this.profile = next;
      saveProfile(this.profile);
      bus.emit("profile", this.profile);
    });
  }

  spawnPlayer(): void {
    const sprite = hd(this.add.image(0, 40, "cutter-albatross").setDepth(20), 92, 128);
    const label = this.add
      .text(0, 40, this.profile.handle, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "13px",
        color: "#183244",
        backgroundColor: "#FAF3E3",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);
    this.player = {
      handle: this.profile.handle,
      x: 0,
      y: 40,
      heading: Math.PI / 2,
      speed: 0,
      sprite,
      label,
      wake: [],
      hull: this.run.hull,
      gold: 0,
      emoteUntil: 0,
      shipKey: "cutter-albatross",
    };
  }

  spawnActionField(): void {
    this.clearActionField();
    for (const crate of this.world.crates) {
      const key = crate.kind === "barrel" ? "sea-barrel" : "sea-crate";
      const sprite = hd(this.add.image(crate.x, crate.y, key).setDepth(12), crate.kind === "barrel" ? 30 : 38, crate.kind === "barrel" ? 34 : 34);
      this.crates.push({ id: crate.id, x: crate.x, y: crate.y, gold: crate.gold, alive: true, sprite });
    }
    for (const ring of this.world.rings) {
      const sprite = hd(this.add.image(ring.x, ring.y, "wind-ring").setDepth(11), ring.radius * 2.1, ring.radius * 2.1);
      this.rings.push({ id: ring.id, x: ring.x, y: ring.y, radius: ring.radius, readyAt: 0, sprite });
    }
    for (const fort of this.world.forts) {
      const sprite = hd(this.add.image(fort.x, fort.y, "pirate-fort").setDepth(10), 220, 188);
      const flag = this.add
        .text(fort.x, fort.y - 78, "⚔️", { fontSize: "22px" })
        .setOrigin(0.5)
        .setDepth(23);
      const towers: TowerActor[] = fort.towers.map((tower) => {
        const tSprite = hd(this.add.image(tower.x, tower.y, "fort-tower").setDepth(13), 58, 74);
        const hpBar = this.add.graphics().setDepth(23);
        return {
          id: tower.id,
          x: tower.x,
          y: tower.y,
          hp: tower.hp,
          maxHp: tower.maxHp,
          fireAt: 0,
          aimUntil: 0,
          sprite: tSprite,
          hpBar,
        };
      });
      this.forts.push({
        id: fort.id,
        name: fort.name,
        x: fort.x,
        y: fort.y,
        radius: fort.radius,
        vaultGold: fort.vaultGold,
        captured: false,
        sprite,
        flag,
        towers,
      });
    }
    for (const dock of this.world.outposts) {
      const sprite = hd(this.add.image(dock.x, dock.y, "outpost-dock").setDepth(10), 128, 64);
      sprite.setTint(0xfff1b0);
      const label = this.add
        .text(dock.x, dock.y + 40, `💰 ${dock.name}`, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          color: "#183244",
          backgroundColor: "#FAF3E3",
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5, 0)
        .setDepth(22);
      this.docks.push({ id: dock.id, name: dock.name, x: dock.x, y: dock.y, sprite, label });
    }
    for (const cove of this.world.coves) {
      const sprite = hd(this.add.image(cove.x, cove.y, "treasure-wreck").setDepth(11), 118, 76);
      sprite.setTint(0xffe08a);
      this.coves.push({
        id: cove.id,
        name: cove.name,
        x: cove.x,
        y: cove.y,
        gold: cove.gold,
        smashed: false,
        sprite,
      });
      this.coveReefs.push(hd(this.add.image(cove.x + 46, cove.y + 18, "hazard-shoal").setDepth(8), 54, 46));
      this.coveReefs.push(hd(this.add.image(cove.x - 40, cove.y + 22, "hazard-shoal").setDepth(8), 48, 42));
    }
    for (const npc of this.world.npcs) {
      const key = npc.kind === "raider" ? "cutter-raider" : "cutter-merchant";
      const sprite = hd(this.add.image(npc.x, npc.y, key).setDepth(18), 84, 116);
      const label = this.add
        .text(npc.x, npc.y, npc.kind === "raider" ? "Raider Sloop" : "Merchant", {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          color: npc.kind === "raider" ? "#FAF3E3" : "#183244",
          backgroundColor: npc.kind === "raider" ? "#8B1E2D" : "#F2B705",
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5, 1)
        .setDepth(22);
      this.npcs.push({
        id: npc.id,
        kind: npc.kind,
        x: npc.x,
        y: npc.y,
        heading: npc.heading,
        hp: npc.hp,
        maxHp: npc.hp,
        gold: npc.gold,
        alive: true,
        fireAt: 0,
        sprite,
        label,
        hpBar: this.add.graphics().setDepth(23),
      });
    }
  }

  resetVoyageActors(): void {
    this.spawnActionField();
    for (const shot of this.shots) shot.sprite.destroy();
    this.shots = [];
    for (const coin of this.coins) coin.sprite.destroy();
    this.coins = [];
  }

  clearActionField(): void {
    for (const crate of this.crates) crate.sprite.destroy();
    for (const ring of this.rings) ring.sprite.destroy();
    for (const fort of this.forts) {
      fort.sprite.destroy();
      fort.flag.destroy();
      for (const tower of fort.towers) {
        tower.sprite.destroy();
        tower.hpBar.destroy();
      }
    }
    for (const dock of this.docks) {
      dock.sprite.destroy();
      dock.label.destroy();
    }
    for (const cove of this.coves) cove.sprite.destroy();
    for (const reef of this.coveReefs) reef.destroy();
    this.coveReefs = [];
    for (const npc of this.npcs) {
      npc.sprite.destroy();
      npc.label.destroy();
      npc.hpBar.destroy();
    }
    this.crates = [];
    this.rings = [];
    this.forts = [];
    this.docks = [];
    this.coves = [];
    this.npcs = [];
  }

  drawStaticWorld(): void {
    this.portSprite = this.add.container(0, 0).setDepth(8);
    const port = hd(this.add.image(0, 0, "home-port"), 230, 180);
    this.portSprite.add(port);

    for (const island of this.world.islands) {
      const key =
        island.biome === "brass_observatory"
          ? "island-observatory"
          : island.biome === "obsidian_caldera"
            ? "island-caldera"
            : island.biome === "glacier_spire"
              ? "island-glacier"
              : "island-atoll";
      const container = this.add.container(island.x, island.y).setDepth(9);
      const body = hd(this.add.image(0, 0, key), island.radius * 2.4, island.radius * 2.15);
      const chest = hd(this.add.image(10, 18, "prop-chest"), 28, 22);
      container.add([body, chest]);
      const globalBeacon = harbor.world?.discoveries.some((row) => row.island_id === island.id);
      if (this.profile.beacons[island.id] || globalBeacon) {
        container.add(hd(this.add.image(-18, -10, "prop-beacon"), 22, 34));
      }
      this.islandSprites.set(island.id, container);
      const ripple = hd(this.add.image(island.x, island.y + 8, "island-ripple").setDepth(6).setAlpha(0.55), 150, 100);
      ripple.setData("phase", island.x * 0.01);
      this.rippleSprites.push(ripple);
      const tag = this.add
        .text(island.x, island.y + island.radius + 18, `${island.name} · +${island.chestGold}G`, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          color: "#183244",
          backgroundColor: "#FAF3E3",
          padding: { x: 8, y: 3 },
        })
        .setOrigin(0.5, 0)
        .setDepth(42);
      this.islandLabels.set(island.id, tag);
    }

    for (const shoal of this.world.shoals) {
      const img = hd(this.add.image(shoal.x, shoal.y, "hazard-shoal").setDepth(7), shoal.radius * 2.1, shoal.radius * 1.8);
      this.hazardSprites.push(img);
    }
    for (const geyser of this.world.geysers) {
      const img = hd(this.add.image(geyser.x, geyser.y, "hazard-geyser").setDepth(7), 90, 90);
      img.setData("geyser", geyser);
      this.hazardSprites.push(img);
    }
    for (const gyre of this.world.gyres) {
      const img = hd(this.add.image(gyre.x, gyre.y, "hazard-gyre").setDepth(4), gyre.radius * 1.6, gyre.radius * 1.6);
      img.setData("spin", true);
      this.hazardSprites.push(img);
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.drawOcean();
    this.drawRibbons();
    this.updateHazards(dt);
    this.updateLiveSailors();
    this.updateNpcs(dt);
    this.updateForts();
    this.updateShots(dt);
    this.updateCoins(dt);
    this.updateRings();

    if (this.sailing && !this.pausedModal && !this.sunkLock) {
      this.updatePlayer(dt);
      this.checkWorldInteractions();
      this.tryAutoBroadside();
    } else {
      this.syncBoat(this.player);
    }

    this.drawCombatCues();
    this.updateGustVisuals();
    this.updateCameraMood();
    if (this.time.now - this.lastHud > 80) this.emitHud(false);

    if (Phaser.Input.Keyboard.JustDown(this.keys.M!)) {
      this.mapOpen = !this.mapOpen;
      this.emitHud(true);
    }
    if (this.sailing && (Phaser.Input.Keyboard.JustDown(this.keys.SPACE!) || Phaser.Input.Keyboard.JustDown(this.keys.SHIFT!))) {
      this.tryGust();
    }
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.E!)) this.tryClaim();
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.F!)) this.tryBroadside();
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.Q!)) {
      this.showEmote(this.player, "Ahoy!");
      seaLink.sendEmote("Ahoy!");
    }
  }

  updatePlayer(dt: number): void {
    const wing = wingStats(this.profile.upgrades.wing);
    const trim = cargoTrim(this.run.cargo);
    let dx = 0;
    let dy = 0;
    if (this.keys.A?.isDown || this.keys.LEFT?.isDown) dx -= 1;
    if (this.keys.D?.isDown || this.keys.RIGHT?.isDown) dx += 1;
    if (this.keys.W?.isDown || this.keys.UP?.isDown) dy -= 1;
    if (this.keys.S?.isDown || this.keys.DOWN?.isDown) dy += 1;
    if (Math.hypot(this.joy.x, this.joy.y) > 0.12) {
      dx = this.joy.x;
      dy = this.joy.y;
    }
    const desired = headingFromInput(dx, dy);
    if (desired !== null) {
      this.player.heading = steerToward(this.player.heading, desired, TURN_RATE * trim.turn, dt);
    }

    const ribbon = this.ribbonBoost(this.player.x, this.player.y);
    const gust = this.time.now < this.gustingUntil ? GUST_DASH_MULT : 1;
    const wind = this.time.now < this.windBoostUntil ? 1.45 : 1;
    const target = wing.cruiseSpeed * trim.speed * ribbon * gust * wind;
    this.player.speed = Phaser.Math.Linear(this.player.speed, target, 1 - Math.pow(0.0008, dt));
    this.player.x += Math.cos(this.player.heading) * this.player.speed * dt;
    this.player.y += Math.sin(this.player.heading) * this.player.speed * dt;
    const clamped = clampToWorld(this.player.x, this.player.y);
    this.player.x = clamped.x;
    this.player.y = clamped.y;
    this.pushFromIslands(this.player);
    this.recordWake(this.player);
    this.syncBoat(this.player);
    this.broadcastSea();

    if (this.time.now < this.invulnUntil) {
      this.player.sprite.setAlpha(Math.floor(this.time.now / 80) % 2 === 0 ? 0.35 : 1);
    } else {
      this.player.sprite.setAlpha(1);
    }
  }

  updateNpcs(dt: number): void {
    const t = this.time.now / 1000;
    for (const npc of this.npcs) {
      if (!npc.alive) {
        npc.sprite.setVisible(false);
        npc.label.setVisible(false);
        npc.hpBar.clear();
        continue;
      }
      npc.heading += Math.sin(t * 0.6 + npc.x * 0.01) * 0.8 * dt;
      const speed = npc.kind === "raider" ? 78 : 64;
      npc.x += Math.cos(npc.heading) * speed * dt;
      npc.y += Math.sin(npc.heading) * speed * dt;
      const home = this.world.npcs.find((row) => row.id === npc.id);
      if (home && dist(npc.x, npc.y, home.x, home.y) > 220) {
        npc.heading = Math.atan2(home.y - npc.y, home.x - npc.x);
      }
      const clamped = clampToWorld(npc.x, npc.y);
      npc.x = clamped.x;
      npc.y = clamped.y;
      npc.sprite.setPosition(npc.x, npc.y);
      npc.sprite.setRotation(npc.heading + Math.PI / 2);
      npc.label.setPosition(npc.x, npc.y - 54);
      this.drawHpBar(npc.hpBar, npc.x, npc.y - 68, npc.hp, npc.maxHp);
      if (
        this.sailing &&
        npc.kind === "raider" &&
        this.time.now > npc.fireAt &&
        dist(npc.x, npc.y, this.player.x, this.player.y) < 240
      ) {
        npc.fireAt = this.time.now + 1400;
        this.spawnShot(npc.x, npc.y, this.player.x, this.player.y, true, "Raider Shot");
      }
    }
  }

  updateForts(): void {
    for (const fort of this.forts) {
      fort.flag.setText(fort.captured ? "⚑" : "⚔️");
      fort.flag.setColor(fort.captured ? "#F2B705" : "#8B1E2D");
      for (const tower of fort.towers) {
        tower.sprite.setVisible(tower.hp > 0);
        if (tower.hp <= 0) {
          tower.hpBar.clear();
          continue;
        }
        this.drawHpBar(tower.hpBar, tower.x, tower.y - 42, tower.hp, tower.maxHp);
        if (!this.sailing || fort.captured) continue;
        const range = dist(tower.x, tower.y, this.player.x, this.player.y);
        if (range < 280 && this.time.now > tower.fireAt) {
          if (tower.aimUntil === 0) tower.aimUntil = this.time.now + 700;
          if (this.time.now >= tower.aimUntil) {
            tower.fireAt = this.time.now + 1600;
            tower.aimUntil = 0;
            this.spawnShot(tower.x, tower.y, this.player.x, this.player.y, true, "Fort Cannon");
          }
        } else if (range >= 280) {
          tower.aimUntil = 0;
        }
      }
    }
  }

  updateShots(dt: number): void {
    for (const shot of this.shots) {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      shot.sprite.setPosition(shot.x, shot.y);
      if (shot.life <= 0) {
        this.splash(shot.x, shot.y);
        shot.sprite.destroy();
        continue;
      }
      if (shot.enemy) {
        if (this.sailing && this.time.now > this.invulnUntil && dist(shot.x, shot.y, this.player.x, this.player.y) < 22) {
          shot.life = 0;
          shot.sprite.destroy();
          this.hurtPlayer(shot.source);
        }
        continue;
      }
      for (const npc of this.npcs) {
        if (!npc.alive) continue;
        if (dist(shot.x, shot.y, npc.x, npc.y) < 26) {
          shot.life = 0;
          shot.sprite.destroy();
          this.hitNpc(npc);
          break;
        }
      }
      if (shot.life <= 0) continue;
      for (const fort of this.forts) {
        for (const tower of fort.towers) {
          if (tower.hp <= 0) continue;
          if (dist(shot.x, shot.y, tower.x, tower.y) < 28) {
            shot.life = 0;
            shot.sprite.destroy();
            this.hitTower(fort, tower);
            break;
          }
        }
      }
      if (shot.life <= 0) continue;
      for (const crate of this.crates) {
        if (!crate.alive) continue;
        if (dist(shot.x, shot.y, crate.x, crate.y) < 24) {
          shot.life = 0;
          shot.sprite.destroy();
          this.burstCrate(crate);
          break;
        }
      }
      if (shot.life <= 0) continue;
      for (const cove of this.coves) {
        if (cove.smashed) continue;
        if (dist(shot.x, shot.y, cove.x, cove.y) < 36) {
          shot.life = 0;
          shot.sprite.destroy();
          this.smashCove(cove);
          break;
        }
      }
    }
    this.shots = this.shots.filter((shot) => shot.life > 0);
  }

  updateCoins(dt: number): void {
    for (const coin of this.coins) {
      const pulled = magnetPull(coin, this.player, dt, 170);
      coin.x = pulled.x;
      coin.y = pulled.y;
      coin.sprite.setPosition(coin.x, coin.y);
      if (this.sailing && dist(coin.x, coin.y, this.player.x, this.player.y) < 26) {
        if (coin.heart) {
          this.run.hull = Math.min(this.run.maxHull, this.run.hull + 1);
          this.toast("+1 ♥ Repair Plank");
        } else {
          this.run.unbankedGold += coin.gold;
          audio.play("coin");
        }
        coin.sprite.destroy();
        coin.gold = -1;
      }
    }
    this.coins = this.coins.filter((coin) => coin.gold >= 0);
  }

  updateRings(): void {
    for (const ring of this.rings) {
      ring.sprite.setAlpha(0.72 + Math.sin(this.time.now / 220) * 0.22);
      if (!this.sailing || this.time.now < ring.readyAt) continue;
      if (dist(this.player.x, this.player.y, ring.x, ring.y) < ring.radius) {
        ring.readyAt = this.time.now + 7000;
        this.windBoostUntil = this.time.now + 900;
        audio.play("ring");
        this.toast("Wind Boost Ring!");
      }
    }
  }

  updateLiveSailors(): void {
    for (const event of seaLink.takeEvents()) {
      if (event.type === "broadside" && event.target && seaLink.sailors.some((s) => s.id === event.target && s.handle === this.profile.handle)) {
        this.hurtPlayer("Rival Broadside");
      }
      if (event.type === "emote" && event.id) {
        const boat = this.liveBoats.find((item) => item.shipKey === event.id);
        if (boat && event.text) this.showEmote(boat, event.text);
      }
    }
    const others = seaLink.sailors.filter((sailor) => sailor.handle !== this.profile.handle);
    const seen = new Set(others.map((sailor) => sailor.id));
    for (const boat of this.liveBoats) {
      if (!seen.has(boat.shipKey)) {
        boat.sprite.destroy();
        boat.label.destroy();
        boat.emote?.destroy();
      }
    }
    this.liveBoats = this.liveBoats.filter((boat) => seen.has(boat.shipKey));
    for (const sailor of others) {
      let boat = this.liveBoats.find((item) => item.shipKey === sailor.id);
      if (!boat) {
        boat = this.makeLiveBoat(sailor.id, sailor.handle, sailor.x, sailor.y);
        this.liveBoats.push(boat);
      }
      boat.x = sailor.x;
      boat.y = sailor.y;
      boat.heading = sailor.heading;
      boat.wake = sailor.wake ?? [];
      boat.gold = sailor.gold;
      this.syncBoat(boat);
      if (sailor.emote && this.time.now > boat.emoteUntil) this.showEmote(boat, sailor.emote);
    }
  }

  makeLiveBoat(id: string, handle: string, x: number, y: number): Boat {
    const sprite = hd(this.add.image(x, y, "cutter-live").setDepth(18), 84, 116);
    const label = this.add
      .text(x, y, `● ${handle}`, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: "#0E5B3A",
        backgroundColor: "#E5FFF4",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);
    return {
      handle,
      x,
      y,
      heading: 0,
      speed: 0,
      sprite,
      label,
      wake: [],
      hull: 3,
      gold: 0,
      emoteUntil: 0,
      shipKey: id,
    };
  }

  broadcastSea(): void {
    if (!this.sailing || !seaLink.connected) return;
    if (this.time.now - this.lastSeaSend < 90) return;
    this.lastSeaSend = this.time.now;
    seaLink.sendState({
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      speed: this.player.speed,
      wake: this.player.wake.slice(-18),
      gold: this.run.unbankedGold,
      zone: zoneAt(this.player.x, this.player.y),
      pennant: false,
    });
  }

  updateHazards(dt: number): void {
    for (const sprite of this.hazardSprites) {
      const img = sprite as Phaser.GameObjects.Image;
      if (img.getData("spin")) img.rotation += dt * 1.4;
      const geyser = img.getData("geyser") as World["geysers"][number] | undefined;
      if (geyser) {
        const pulse = (Math.sin((this.time.now / 1000 / geyser.period) * Math.PI * 2 + geyser.phase) + 1) / 2;
        img.setDisplaySize(90 * (0.85 + pulse * 0.45), 90 * (0.85 + pulse * 0.45));
        img.setAlpha(0.55 + pulse * 0.45);
        if (this.sailing && pulse > 0.86 && dist(this.player.x, this.player.y, geyser.x, geyser.y) < geyser.radius) {
          this.hurtPlayer("Tide Geyser");
        }
      }
    }
    if (!this.sailing) return;
    for (const shoal of this.world.shoals) {
      if (dist(this.player.x, this.player.y, shoal.x, shoal.y) < shoal.radius + 10) {
        this.hurtPlayer("Reef Rocks");
        this.player.speed *= 0.86;
      }
    }
    for (const cove of this.coves) {
      if (dist(this.player.x, this.player.y, cove.x + 46, cove.y + 18) < 28 || dist(this.player.x, this.player.y, cove.x - 40, cove.y + 22) < 26) {
        this.hurtPlayer("Reef Rocks");
      }
    }
  }

  checkWorldInteractions(): void {
    if (inHomePort(this.player.x, this.player.y) && this.run.unbankedGold > 0) {
      this.returnToPort(false);
      return;
    }

    this.nearbyDock = this.docks.find((dock) => dist(this.player.x, this.player.y, dock.x, dock.y) < 78) ?? null;

    for (const crate of this.crates) {
      if (crate.alive && dist(this.player.x, this.player.y, crate.x, crate.y) < 36) this.burstCrate(crate);
    }
    for (const cove of this.coves) {
      if (!cove.smashed && dist(this.player.x, this.player.y, cove.x, cove.y) < 42) this.smashCove(cove);
    }

    for (const island of this.world.islands) {
      if (this.profile.beacons[island.id] && !this.waypointSeen.has(island.id)) {
        if (dist(this.player.x, this.player.y, island.x, island.y) < island.radius + 70) {
          this.waypointSeen.add(island.id);
        }
      }
    }
  }

  tryAutoBroadside(): void {
    if (this.time.now - this.lastAutoFire < 680) return;
    const target = this.nearestArcTarget(AUTO_BROADSIDE_RANGE);
    if (!target) return;
    this.lastAutoFire = this.time.now;
    this.fireAt(target.x, target.y, false);
  }

  tryBroadside(): void {
    if (!this.sailing) return;
    if (this.time.now - this.lastSalvo < 420) return;
    this.lastSalvo = this.time.now;
    const target = this.nearestTarget(HEAVY_SALVO_RANGE);
    const aimX = target?.x ?? this.player.x + Math.cos(this.player.heading + Math.PI / 2) * 140;
    const aimY = target?.y ?? this.player.y + Math.sin(this.player.heading + Math.PI / 2) * 140;
    this.fireAt(aimX, aimY, true);
    const otherX = this.player.x + Math.cos(this.player.heading - Math.PI / 2) * 140;
    const otherY = this.player.y + Math.sin(this.player.heading - Math.PI / 2) * 140;
    this.spawnShot(this.player.x, this.player.y, otherX, otherY, false, "player");
  }

  fireAt(x: number, y: number, heavy: boolean): void {
    audio.play("cannon");
    this.muzzleSmoke();
    this.spawnShot(this.player.x, this.player.y, x, y, false, "player");
    if (heavy) {
      this.spawnShot(this.player.x, this.player.y, x + 10, y - 8, false, "player");
      this.spawnShot(this.player.x, this.player.y, x - 10, y + 8, false, "player");
    }
    this.cameras.main.shake(70, 0.0025);
  }

  nearestArcTarget(range: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = range;
    const consider = (x: number, y: number) => {
      if (!inBroadsideArc(this.player.heading, this.player, { x, y }, range)) return;
      const d = dist(this.player.x, this.player.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    };
    for (const npc of this.npcs) if (npc.alive) consider(npc.x, npc.y);
    for (const fort of this.forts) for (const tower of fort.towers) if (tower.hp > 0) consider(tower.x, tower.y);
    for (const crate of this.crates) if (crate.alive) consider(crate.x, crate.y);
    for (const cove of this.coves) if (!cove.smashed) consider(cove.x, cove.y);
    return best;
  }

  nearestTarget(range: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = range;
    const consider = (x: number, y: number) => {
      const d = dist(this.player.x, this.player.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    };
    for (const npc of this.npcs) if (npc.alive) consider(npc.x, npc.y);
    for (const fort of this.forts) for (const tower of fort.towers) if (tower.hp > 0) consider(tower.x, tower.y);
    for (const crate of this.crates) if (crate.alive) consider(crate.x, crate.y);
    return best;
  }

  spawnShot(x: number, y: number, tx: number, ty: number, enemy: boolean, source: string): void {
    const ang = Math.atan2(ty - y, tx - x);
    const speed = enemy ? 240 : 320;
    const sprite = hd(
      this.add.image(x, y, enemy ? "cannonball-enemy" : "cannonball").setDepth(17),
      enemy ? 14 : 12,
      enemy ? 14 : 12,
    );
    if (enemy) sprite.setTint(0xff4a4a);
    this.shots.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      enemy,
      source,
      sprite,
      life: 1.15,
    });
  }

  hitNpc(npc: NpcShip): void {
    npc.hp -= 1;
    audio.play("hit");
    this.sparks(npc.x, npc.y);
    if (npc.hp > 0) return;
    npc.alive = false;
    this.burstCoins(npc.x, npc.y, npc.gold, npc.kind === "raider" && Math.random() < 0.45);
    this.toast(npc.kind === "raider" ? "Raider Sloop sunk! Gold inbound." : "Merchant hold burst open!");
  }

  hitTower(fort: FortActor, tower: TowerActor): void {
    tower.hp -= 1;
    audio.play("hit");
    this.sparks(tower.x, tower.y);
    if (tower.hp > 0) return;
    audio.play("explode");
    this.burst(tower.x, tower.y, "smoke1", 8);
    tower.sprite.setVisible(false);
    if (fortCaptured(fort.towers) && !fort.captured) this.captureFort(fort);
  }

  captureFort(fort: FortActor): void {
    fort.captured = true;
    audio.play("fanfare");
    this.burstCoins(fort.x, fort.y, fort.vaultGold || FORT_VAULT_GOLD, false);
    this.toast(`${fort.name} captured! Vault +${fort.vaultGold} G`);
  }

  burstCrate(crate: CrateActor): void {
    if (!crate.alive) return;
    crate.alive = false;
    crate.sprite.setVisible(false);
    audio.play("smash");
    this.burstCoins(crate.x, crate.y, crate.gold, false);
  }

  smashCove(cove: CoveActor): void {
    if (cove.smashed) return;
    cove.smashed = true;
    cove.sprite.setAlpha(0.45);
    audio.play("smash");
    this.burstCoins(cove.x, cove.y, cove.gold, false);
    this.toast(`${cove.name} treasure burst into the sea!`);
  }

  burstCoins(x: number, y: number, gold: number, heart: boolean): void {
    const n = Math.max(4, Math.min(12, Math.round(gold / 18)));
    const each = Math.max(4, Math.round(gold / n));
    for (let i = 0; i < n; i += 1) {
      const ang = (i / n) * Math.PI * 2;
      const sprite = hd(this.add.image(x, y, "gold-coin").setDepth(16), 18, 18);
      this.coins.push({
        x: x + Math.cos(ang) * 18,
        y: y + Math.sin(ang) * 18,
        gold: each,
        heart: false,
        sprite,
      });
    }
    if (heart) {
      const sprite = hd(this.add.image(x, y - 12, "repair-heart").setDepth(16), 20, 18);
      this.coins.push({ x, y: y - 12, gold: 0, heart: true, sprite });
    }
  }

  tryGust(): void {
    if (!this.sailing || !gustReady(this.time.now, this.gustReadyAt)) return;
    this.gustReadyAt = this.time.now + GUST_COOLDOWN_MS;
    this.gustingUntil = this.time.now + GUST_DASH_MS;
    this.invulnUntil = Math.max(this.invulnUntil, this.time.now + 280);
    this.player.speed *= GUST_DASH_MULT;
    audio.play("gust");
    this.cameras.main.shake(120, 0.004);
    this.burst(
      this.player.x - Math.cos(this.player.heading) * 28,
      this.player.y - Math.sin(this.player.heading) * 28,
      "wake-foam",
      6,
    );
  }

  hurtPlayer(source: string): void {
    if (this.time.now < this.invulnUntil || !this.sailing) return;
    this.run.hull = Math.max(0, this.run.hull - 1);
    this.invulnUntil = this.time.now + 900;
    this.damageFlashUntil = this.time.now + 300;
    this.combatFeed = damageFeed(source);
    this.combatFeedUntil = this.time.now + 1800;
    this.cameras.main.shake(180, 0.01);
    audio.play("hurt");
    audio.play("hit");
    this.burst(this.player.x, this.player.y, "splinter", 7);
    const tag = this.add
      .text(this.player.x, this.player.y - 40, "-1 ♥", {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "20px",
        color: "#E23B3B",
        fontStyle: "800",
      })
      .setOrigin(0.5)
      .setDepth(40);
    this.tweens.add({
      targets: tag,
      y: tag.y - 36,
      alpha: 0,
      duration: 700,
      onComplete: () => tag.destroy(),
    });
    this.emitHud(true);
    if (isSunk(this.run)) this.sinkPlayer(source);
  }

  sinkPlayer(reason: string): void {
    this.sunkLock = true;
    const lost = this.run.unbankedGold;
    const sunk = sinkRun(this.profile, this.run);
    this.profile = sunk.profile;
    this.run = sunk.run;
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    void harborSink(this.profile, {
      lost_gold: lost,
      islands_charted: this.run.islandsLooted.length,
      pvp_salvaged: this.pvpSalvaged,
    });
    bus.emit("toast", `${reason} sank the cutter. Lost ${lost} unbanked Gold. Banked Gold is safe.`);
    bus.emit("screen", "sunk");
    this.time.delayedCall(1800, () => this.returnToPort(true));
  }

  bankAtDock(): void {
    if (!this.nearbyDock) return;
    this.bankGold(this.nearbyDock.name);
  }

  repairAtDock(): void {
    if (!this.nearbyDock) return;
    if (this.run.hull >= this.run.maxHull) {
      this.toast("Hull is already sound.");
      return;
    }
    if (this.profile.bankedGold < OUTPOST_REPAIR_COST) {
      this.toast("Need 50 banked Gold to repair.");
      return;
    }
    this.profile = { ...this.profile, bankedGold: this.profile.bankedGold - OUTPOST_REPAIR_COST };
    this.run.hull = Math.min(this.run.maxHull, this.run.hull + 1);
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    audio.play("bank");
    this.toast("Outpost patched 1 Heart for 50 G.");
  }

  openDiscovery(island: Island): void {
    this.pausedModal = true;
    this.discoveryIsland = island;
    const payload: DiscoveryPayload = {
      islandId: island.id,
      name: island.name,
      zoneName: ZONE_NAMES[island.zone],
      landmarkIndex: island.landmarkIndex,
      landmarkCount: island.landmarkCount,
      lore: island.lore,
      chestGold: island.chestGold,
      waypointBonus: 15,
      firstCharted: !this.profile.beacons[island.id],
      plaque: `Plaque: ${this.profile.handle} · Voyage #${this.world.voyageNumber}`,
      previewGoldFrom: this.run.unbankedGold,
      previewGoldTo: this.run.unbankedGold + island.chestGold,
      cargo: this.run.cargo,
      cargoCap: CARGO_CAPACITY,
    };
    bus.emit("discovery", payload);
  }

  tryClaim(): void {
    if (this.nearbyDock) {
      this.bankAtDock();
      return;
    }
    const island = this.discoveryIsland ?? islandInReach(this.world, this.player.x, this.player.y, 40);
    if (!island) return;
    if (!this.discoveryIsland) {
      this.openDiscovery(island);
      return;
    }
    const result = claimIsland(this.profile, this.run, island, `Voyage #${this.world.voyageNumber}`);
    if (result.cargoBlocked) {
      this.toast("Cargo Hold is full. Bank at Home Port!");
      return;
    }
    if (result.alreadyLooted) {
      this.toast("This chest is already aboard.");
      return;
    }
    this.profile = result.profile;
    this.run = result.run;
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    if (result.firstCharted) {
      this.runDiscoveries.push({ island_id: island.id, island_name: island.name });
      void harborPlant(island.id, island.name);
      if (seaLink.socket?.readyState === WebSocket.OPEN) {
        seaLink.socket.send(JSON.stringify({ type: "beacon", island_id: island.id, island_name: island.name }));
      }
    }
    const container = this.islandSprites.get(island.id);
    if (container) container.add(hd(this.add.image(-18, -10, "prop-beacon"), 22, 34));
    this.pausedModal = false;
    this.discoveryIsland = null;
    bus.emit("discovery", null);
    this.toast(
      result.firstCharted
        ? `First Charted! +${result.chestGold} G and a Chart Beacon.`
        : `Chest hauled: +${result.chestGold} G`,
    );
  }

  ribbonBoost(x: number, y: number): number {
    const boost = wingStats(this.profile.upgrades.wing).ribbonBoost;
    for (const ribbon of this.world.ribbons) {
      for (let i = 0; i < ribbon.points.length - 1; i += 1) {
        const a = ribbon.points[i]!;
        const b = ribbon.points[i + 1]!;
        if (pointToSegment(x, y, a.x, a.y, b.x, b.y) < ribbon.width * 0.55) return boost;
      }
    }
    return 1;
  }

  recordWake(boat: Boat): void {
    boat.wake.push({ x: boat.x, y: boat.y });
    if (boat.wake.length > 18) boat.wake.shift();
    if (boat.wake.length % 2 === 0 && this.cameras.main.worldView.contains(boat.x, boat.y)) {
      const foam = hd(this.add.image(boat.x, boat.y, "wake-foam").setDepth(3).setAlpha(0.55), 28, 16);
      this.tweens.add({
        targets: foam,
        alpha: 0,
        duration: 700,
        onComplete: () => foam.destroy(),
      });
    }
  }

  syncBoat(boat: Boat): void {
    boat.sprite.setPosition(boat.x, boat.y);
    boat.sprite.setRotation(boat.heading + Math.PI / 2);
    boat.label.setPosition(boat.x, boat.y - 56);
  }

  pushFromIslands(boat: Boat): void {
    for (const island of this.world.islands) {
      const d = dist(boat.x, boat.y, island.x, island.y);
      const min = island.radius * 0.72;
      if (d < min && d > 0.1) {
        const push = (min - d) / d;
        boat.x += (boat.x - island.x) * push;
        boat.y += (boat.y - island.y) * push;
      }
    }
    for (const fort of this.forts) {
      const d = dist(boat.x, boat.y, fort.x, fort.y);
      if (d < 48 && d > 0.1) {
        const push = (48 - d) / d;
        boat.x += (boat.x - fort.x) * push;
        boat.y += (boat.y - fort.y) * push;
      }
    }
    if (dist(boat.x, boat.y, 0, 0) < 36) {
      const d = dist(boat.x, boat.y, 0, 0) || 1;
      boat.x = (boat.x / d) * 36;
      boat.y = (boat.y / d) * 36;
    }
  }

  drawOcean(): void {
    const cam = this.cameras.main;
    const x = cam.worldView.x;
    const y = cam.worldView.y;
    const w = cam.worldView.width;
    const h = cam.worldView.height;
    this.oceanGfx.clear();
    this.oceanGfx.fillStyle(oceanColor(this.player.x, this.player.y), 1);
    this.oceanGfx.fillRect(x - 20, y - 20, w + 40, h + 40);
    this.oceanGfx.fillStyle(0x7ee7ef, 0.12);
    this.oceanGfx.fillCircle(this.player.x, this.player.y, 420);
    drawOceanWaves(this.oceanGfx, new Phaser.Geom.Rectangle(x, y, w, h), this.time.now);
    this.oceanGfx.lineStyle(3, 0xffffff, 0.28);
    this.oceanGfx.strokeCircle(0, 0, HOME_PORT_RADIUS);
    for (const ripple of this.rippleSprites) {
      const phase = (ripple.getData("phase") as number) + this.time.now / 700;
      ripple.setAlpha(0.35 + (Math.sin(phase) + 1) * 0.12);
    }
  }

  drawRibbons(): void {
    this.ribbonGfx.clear();
    const t = this.time.now / 400;
    for (const ribbon of this.world.ribbons) {
      this.ribbonGfx.lineStyle(22, 0x5be7c4, 0.28);
      this.strokeRibbon(ribbon.points);
      this.ribbonGfx.lineStyle(5, 0xe8fbff, 0.9);
      this.strokeDashed(ribbon.points, t);
    }
  }

  drawCombatCues(): void {
    this.combatGfx.clear();
    if (!this.sailing) return;
    const nearby = this.nearestTarget(AUTO_BROADSIDE_RANGE + 40);
    if (nearby) {
      this.combatGfx.lineStyle(2, 0xfff6e3, 0.28);
      this.combatGfx.beginPath();
      this.combatGfx.arc(
        this.player.x,
        this.player.y,
        AUTO_BROADSIDE_RANGE,
        this.player.heading + Math.PI / 2 - 0.72,
        this.player.heading + Math.PI / 2 + 0.72,
      );
      this.combatGfx.strokePath();
      this.combatGfx.beginPath();
      this.combatGfx.arc(
        this.player.x,
        this.player.y,
        AUTO_BROADSIDE_RANGE,
        this.player.heading - Math.PI / 2 - 0.72,
        this.player.heading - Math.PI / 2 + 0.72,
      );
      this.combatGfx.strokePath();
    }
    for (const fort of this.forts) {
      for (const tower of fort.towers) {
        if (tower.hp <= 0 || tower.aimUntil === 0) continue;
        this.combatGfx.lineStyle(3, 0xe23b3b, 0.85);
        this.combatGfx.lineBetween(tower.x, tower.y, this.player.x, this.player.y);
        this.combatGfx.strokeCircle(this.player.x, this.player.y, 28);
      }
    }
  }

  updateGustVisuals(): void {
    const dashing = this.time.now < this.gustingUntil;
    this.gustCone.setAlpha(dashing ? 0.9 : 0);
    this.gustCone.setPosition(
      this.player.x - Math.cos(this.player.heading) * 46,
      this.player.y - Math.sin(this.player.heading) * 46,
    );
    this.gustCone.setRotation(this.player.heading + Math.PI / 2);
    this.gustBar.clear();
    if (!this.sailing) return;
    const ratio = gustCooldownRatio(this.time.now, this.gustReadyAt);
    const x = this.player.x - 28;
    const y = this.player.y + 58;
    this.gustBar.fillStyle(0x183244, 0.45);
    this.gustBar.fillRoundedRect(x, y, 56, 7, 3);
    this.gustBar.fillStyle(ratio >= 1 ? 0xf2b705 : 0xfff6e3, 0.95);
    this.gustBar.fillRoundedRect(x, y, 56 * ratio, 7, 3);
  }

  strokeRibbon(points: { x: number; y: number }[]): void {
    if (points.length < 2) return;
    this.ribbonGfx.beginPath();
    this.ribbonGfx.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i += 1) this.ribbonGfx.lineTo(points[i]!.x, points[i]!.y);
    this.ribbonGfx.strokePath();
  }

  strokeDashed(points: { x: number; y: number }[], t: number): void {
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const len = dist(a.x, a.y, b.x, b.y);
      const steps = Math.max(2, Math.floor(len / 18));
      for (let s = 0; s < steps; s += 1) {
        if ((s + Math.floor(t)) % 2 === 0) continue;
        const u0 = s / steps;
        const u1 = Math.min(1, (s + 0.55) / steps);
        this.ribbonGfx.lineBetween(
          a.x + (b.x - a.x) * u0,
          a.y + (b.y - a.y) * u0,
          a.x + (b.x - a.x) * u1,
          a.y + (b.y - a.y) * u1,
        );
      }
    }
  }

  updateCameraMood(): void {
    this.cameras.main.setBackgroundColor(oceanColor(this.player.x, this.player.y));
  }

  drawHpBar(gfx: Phaser.GameObjects.Graphics, x: number, y: number, hp: number, maxHp: number): void {
    gfx.clear();
    gfx.fillStyle(0x183244, 0.55);
    gfx.fillRect(x - 18, y, 36, 5);
    gfx.fillStyle(0xe23b3b, 0.95);
    gfx.fillRect(x - 18, y, 36 * Math.max(0, hp / maxHp), 5);
  }

  muzzleSmoke(): void {
    this.burst(
      this.player.x + Math.cos(this.player.heading + Math.PI / 2) * 22,
      this.player.y + Math.sin(this.player.heading + Math.PI / 2) * 22,
      "smoke1",
      3,
    );
  }

  sparks(x: number, y: number): void {
    this.burst(x, y, "spark", 5);
  }

  splash(x: number, y: number): void {
    const img = hd(this.add.image(x, y, "splash").setDepth(15).setAlpha(0.9), 28, 18);
    this.tweens.add({ targets: img, alpha: 0, duration: 280, onComplete: () => img.destroy() });
  }

  burst(x: number, y: number, key: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const img = hd(this.add.image(x, y, key).setDepth(25), 16, 16);
      this.tweens.add({
        targets: img,
        x: x + (Math.random() - 0.5) * 46,
        y: y + (Math.random() - 0.5) * 46,
        alpha: 0,
        duration: 380,
        onComplete: () => img.destroy(),
      });
    }
  }

  showEmote(boat: Boat, text: string): void {
    boat.emote?.destroy();
    boat.emote = this.add
      .text(boat.x, boat.y - 62, text, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "13px",
        color: "#FAF3E3",
        backgroundColor: "#183244",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(30);
    boat.emoteUntil = this.time.now + 1800;
  }

  toast(message: string): void {
    bus.emit("toast", message);
  }

  compassText(): string {
    if (this.run.unbankedGold > 0) {
      const dock = this.docks[0];
      const portD = Math.hypot(this.player.x, this.player.y);
      const dockD = dock ? dist(this.player.x, this.player.y, dock.x, dock.y) : Infinity;
      if (dock && dockD < portD) return objectiveLabel("bank", dockD, this.run.unbankedGold);
      return objectiveLabel("bank", portD, this.run.unbankedGold);
    }
    const fort = this.forts.find((item) => !item.captured) ?? this.forts[0];
    if (!fort) return objectiveLabel("port", Math.hypot(this.player.x, this.player.y));
    return objectiveLabel("fort", dist(this.player.x, this.player.y, fort.x, fort.y));
  }

  emitHud(force: boolean): void {
    void force;
    this.lastHud = this.time.now;
    const near = islandInReach(this.world, this.player.x, this.player.y, 50);
    const zone = zoneAt(this.player.x, this.player.y);
    const snap: HudSnapshot = {
      zoneName: zoneNameAt(this.player.x, this.player.y),
      zoneId: zone,
      liveSailors: Math.max(1, (seaLink.live || 0) + this.liveBoats.length),
      hearts: Math.ceil(this.run.hull),
      maxHearts: this.run.maxHull,
      unbankedGold: this.run.unbankedGold,
      bankedGold: this.profile.bankedGold,
      cargo: this.run.cargo,
      cargoCap: CARGO_CAPACITY,
      gust: gustCooldownRatio(this.time.now, this.gustReadyAt) * 100,
      gustReady: gustReady(this.time.now, this.gustReadyAt),
      drafting: this.time.now < this.windBoostUntil,
      draftLabel: this.time.now < this.gustingUntil ? "GUST DASH" : this.time.now < this.windBoostUntil ? "WIND BOOST" : "",
      nearIsland: Boolean(near),
      islandHint: this.nearbyDock
        ? `${this.nearbyDock.name} · Bank or Repair`
        : near
          ? `${near.name} · E to claim`
          : "",
      inPort: inHomePort(this.player.x, this.player.y),
      pvp: zone === 4,
      towing: false,
      handle: this.profile.handle,
      astrolabeLevel: this.profile.upgrades.astrolabe,
      playerX: this.player.x,
      playerY: this.player.y,
      heading: this.player.heading,
      atlasRange: 5200,
      mapOpen: this.mapOpen,
      mobile: this.mobile,
      muted: audio.isMuted(),
      compass: this.sailing ? this.compassText() : "",
      combatFeed: this.time.now < this.combatFeedUntil ? this.combatFeed : "",
      damageFlash: this.time.now < this.damageFlashUntil,
      outpostPrompt: this.nearbyDock ? this.nearbyDock.name : "",
      gustRatio: gustCooldownRatio(this.time.now, this.gustReadyAt),
    };
    bus.emit("hud", snap);
    this.game.registry.set("atlas", {
      world: this.world,
      player: { x: this.player.x, y: this.player.y, heading: this.player.heading },
      forts: this.forts.map((fort) => ({ x: fort.x, y: fort.y, captured: fort.captured, name: fort.name })),
      docks: this.docks.map((dock) => ({ x: dock.x, y: dock.y, name: dock.name })),
      raiders: this.npcs.filter((npc) => npc.alive && npc.kind === "raider").map((npc) => ({ x: npc.x, y: npc.y })),
      live: this.liveBoats.map((boat) => ({ x: boat.x, y: boat.y, handle: boat.handle })),
    });
  }

  exposeDebug(): void {
    const api = {
      scene: this,
      setSail: () => this.setSail(),
      openPort: () => this.returnToPort(true),
      teleportToZone: (zone: 1 | 2 | 3 | 4) => {
        const island = this.world.islands.find((i) => i.zone === zone) ?? this.world.islands[0];
        if (!island) return;
        this.sailing = true;
        this.player.x = island.x + island.radius + 96;
        this.player.y = island.y + 28;
        this.cameras.main.centerOn(this.player.x, this.player.y);
        bus.emit("screen", "sail");
      },
      discoverNearest: () => {
        const island = nearestIsland(this.world, this.player.x, this.player.y);
        if (!island) return;
        this.sailing = true;
        this.player.x = island.x + island.radius + 12;
        this.player.y = island.y;
        this.openDiscovery(island);
        bus.emit("screen", "sail");
      },
      discoverObservatory: () => {
        const island =
          this.world.islands.find((i) => i.biome === "brass_observatory") ?? this.world.islands[0];
        if (!island) return;
        this.sailing = true;
        this.pausedModal = false;
        this.player.x = island.x + 18;
        this.player.y = island.y + island.radius + 86;
        this.cameras.main.centerOn(this.player.x, this.player.y);
        this.openDiscovery(island);
        bus.emit("screen", "sail");
      },
      getProfile: () => this.profile,
      getWorld: () => this.world,
      getBoatLabels: () => [
        this.player.label.text,
        ...this.npcs.filter((npc) => npc.alive).map((npc) => npc.label.text),
        ...this.liveBoats.map((bot) => bot.label.text),
      ],
      getFeelState: () => ({
        sailing: this.sailing,
        x: this.player.x,
        y: this.player.y,
        heading: this.player.heading,
        hull: this.run.hull,
        gold: this.run.unbankedGold,
        gustReady: gustReady(this.time.now, this.gustReadyAt),
        gusting: this.time.now < this.gustingUntil,
        mapOpen: this.mapOpen,
        combatFeed: this.combatFeed,
        nearby: {
          crates: this.crates.filter((c) => c.alive && dist(c.x, c.y, this.player.x, this.player.y) < 700).length,
          rings: this.rings.filter((r) => dist(r.x, r.y, this.player.x, this.player.y) < 700).length,
          raiders: this.npcs.filter((n) => n.alive && n.kind === "raider" && dist(n.x, n.y, this.player.x, this.player.y) < 700).length,
          merchants: this.npcs.filter((n) => n.alive && n.kind === "merchant" && dist(n.x, n.y, this.player.x, this.player.y) < 700).length,
          forts: this.forts.filter((f) => dist(f.x, f.y, this.player.x, this.player.y) < 780).length,
        },
        shipTexture: {
          width: this.player.sprite.texture.getSourceImage().width,
          height: this.player.sprite.texture.getSourceImage().height,
        },
        labels: [
          this.player.label.text,
          ...this.npcs.filter((npc) => npc.alive).map((npc) => npc.label.text),
        ],
      }),
      fireSalvo: () => this.tryBroadside(),
      gust: () => this.tryGust(),
      takeDamage: (source = "Raider Shot") => this.hurtPlayer(source),
      heal: () => {
        this.sunkLock = false;
        this.run.hull = this.run.maxHull;
        this.invulnUntil = this.time.now + 2500;
        bus.emit("screen", "sail");
        this.emitHud(true);
      },
      openMap: () => {
        this.mapOpen = true;
        this.emitHud(true);
      },
      teleportNearFort: () => {
        const fort = this.forts[0];
        if (!fort) return;
        this.sailing = true;
        this.player.x = fort.x + 120;
        this.player.y = fort.y + 20;
        this.player.heading = Math.PI;
        this.cameras.main.centerOn(this.player.x, this.player.y);
        bus.emit("screen", "sail");
      },
      teleportNearRaider: () => {
        const raider = this.npcs.find((npc) => npc.kind === "raider" && npc.alive);
        if (!raider) return;
        this.sailing = true;
        this.player.x = raider.x + 70;
        this.player.y = raider.y;
        this.player.heading = Math.PI;
        this.cameras.main.centerOn(this.player.x, this.player.y);
        bus.emit("screen", "sail");
      },
      plantAndBank: async () => {
        this.tryClaim();
        this.returnToPort(false);
      },
    };
    (window as unknown as { __galewake: typeof api }).__galewake = api;
  }
}

function pointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

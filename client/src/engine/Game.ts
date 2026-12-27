import * as THREE from "three";
import { audio } from "../audio/audio";
import { biomeAt, biomeNameAt } from "../core/biomes";
import {
  afterVolley,
  beginTelegraph,
  canBeginAim,
  ENEMY_SHOT_SPEED,
  idleCycle,
  isTelegraphing,
  reloadDuration,
  TELEGRAPH_MS,
  telegraphReady,
  volleySize,
  type FireCycle,
} from "../core/cadence";
import {
  DASH_COOLDOWN_MS,
  DASH_DURATION_MS,
  DASH_IFRAMES_MS,
  DASH_MULT,
  FIRE_COOLDOWN_MS,
  FORT_FIRE_RANGE,
  HARBOR_DOCK_RADIUS,
  KNOT_TO_SPEED,
  PLAYER_RADIUS,
  RAIDER_FIRE_RANGE,
  SAIL_ACCEL,
  SHOT_LIFE,
  SHOT_SPEED,
  STREAM_RADIUS,
  STREAK_WINDOW_MS,
  TURN_RATE,
} from "../core/constants";
import { desktopAim, mobileAim, symmetricVolley } from "../core/aiming";
import { chunkCoord, chunksAround, collectNearby, generateChunk, spawnPoint, starterFort } from "../core/chunks";
import { flashing, resolveObstacleHit, type Obstacle } from "../core/collision";
import { dashCooldownRatio, dashReady, headingFromInput, steerToward, streakMultiplier } from "../core/combat";
import { inHarborRing, tryDock } from "../core/docking";
import { addGold, bankRun, createRun, sinkRun } from "../core/economy";
import { CONQUER_GOLD, conquerFort, conquerToast } from "../core/forts";
import { canCollect, magnetPull, pickupRadius, snapRadius } from "../core/loot";
import { seasonFromDate } from "../core/season";
import { canTakeDamage, grantSpawnShield, spawnShieldActive, spawnShieldRemaining } from "../core/shield";
import type { CaptainProfile, FortProp, IslandProp, LootProp, NpcProp, RunState, ScreenId } from "../core/types";
import { cannonStats, magnetStats, sailStats } from "../core/upgrades";
import { seaLink } from "../net/harbor";
import {
  ModelBank,
  brightenSails,
  flashWhite,
  makeAimLine,
  makeEnemyShot,
  makeFort,
  makeHarbor,
  makeIsland,
  makeLabelSprite,
  makeOceanMaterial,
  makePlayerShot,
  makeShieldRing,
  makeSplashBurst,
  makeTelegraph,
  makeWake,
  tintShip,
} from "./models";

export interface Floater {
  text: string;
  x: number;
  y: number;
  color: string;
  until: number;
}

export interface HudState {
  screen: ScreenId;
  hull: number;
  maxHull: number;
  banked: number;
  unbanked: number;
  shieldMs: number;
  iframe: boolean;
  dockReady: boolean;
  dashRatio: number;
  muted: boolean;
  paused: boolean;
  objective: string;
  fortName: string;
  fortDist: number;
  x: number;
  y: number;
  heading: number;
  aim: number;
  live: number;
  damageText: string;
  sunkLost: number;
  runMs: number;
  fortsRaided: number;
  rivalsSunk: number;
  streak: number;
  streakMult: number;
  biomeName: string;
  regionToast: string;
  conquerToast: string;
  fortsConquered: number;
  pickupRange: number;
  floaters: { text: string; sx: number; sy: number; color: string }[];
  radar: { x: number; y: number; kind: string }[];
  chart: {
    forts: (FortProp & { captured?: boolean })[];
    rivals: { x: number; y: number }[];
    loot: { x: number; y: number }[];
  };
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  enemy: boolean;
  damage: number;
  life: number;
  mesh: THREE.Object3D;
  trail?: THREE.Mesh;
}

interface LiveNpc extends NpcProp {
  maxHp: number;
  alive: boolean;
  mesh: THREE.Object3D;
  cycle: FireCycle;
  flashUntil: number;
  lastFireAt: number;
}

interface LiveFort extends FortProp {
  captured: boolean;
  mesh: THREE.Group;
  cycle: FireCycle;
  flashUntil: number;
  flagFlip: number;
  lastFireAt: number;
}

interface LiveLoot extends LootProp {
  taken: boolean;
  mesh: THREE.Object3D;
}

interface LiveIsle extends IslandProp {
  mesh: THREE.Object3D;
}

interface Burst {
  mesh: THREE.Mesh;
  until: number;
}

export class Game {
  readonly canvas: HTMLCanvasElement;
  profile: CaptainProfile;
  run: RunState;
  screen: ScreenId = "title";
  onHud: ((hud: HudState) => void) | null = null;
  onScreen: ((screen: ScreenId) => void) | null = null;
  onBank: ((amount: number, profile: CaptainProfile) => void) | null = null;
  onSink: ((lost: number, profile: CaptainProfile) => void) | null = null;
  onToast: ((message: string) => void) | null = null;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private models = new ModelBank();
  private ocean: THREE.Mesh;
  private oceanMat: THREE.ShaderMaterial;
  private harborMesh: THREE.Group;
  private titleShip: THREE.Object3D | null = null;
  private playerMesh: THREE.Object3D | null = null;
  private shieldRing = makeShieldRing();
  private aimLine = makeAimLine();
  private wakes: THREE.Mesh[] = [];
  private clock = new THREE.Clock();
  private seed = seasonFromDate().seed;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0, down: false };
  private stick = { x: 0, y: 0, active: false };
  private mouseWorld = { x: 40, y: 0 };
  private usingTouch = false;
  private player = { x: 0, y: 108, heading: 0, vx: 0, vy: 0 };
  private aim = 0;
  private shieldUntil = 0;
  private iframeUntil = 0;
  private dashUntil = 0;
  private dashReadyAt = 0;
  private fireReadyAt = 0;
  private docked = false;
  private paused = false;
  private damageText = "";
  private damageUntil = 0;
  private sunkLost = 0;
  private loaded = new Set<string>();
  private isles = new Map<string, LiveIsle>();
  private forts = new Map<string, LiveFort>();
  private loot = new Map<string, LiveLoot>();
  private npcs = new Map<string, LiveNpc>();
  private shots: Shot[] = [];
  private remote = new Map<string, THREE.Object3D>();
  private telegraphs: THREE.Mesh[] = [];
  private bursts: Burst[] = [];
  private floaters: Floater[] = [];
  private lastHud = 0;
  private ready = false;
  private shakeUntil = 0;
  private shakeAmp = 0;
  private streak = 0;
  private streakUntil = 0;
  private biomeName = "Sunlit Shoals";
  private regionToast = "";
  private regionUntil = 0;
  private conquerBanner = "";
  private conquerUntil = 0;
  private fortsConquered = 0;
  private playerFlashUntil = 0;
  private lastTelegraphDuration = 0;
  private lastVolleyGap = 0;
  private lastReloadMs = 0;

  constructor(canvas: HTMLCanvasElement, profile: CaptainProfile) {
    this.canvas = canvas;
    this.profile = profile;
    this.run = createRun(profile.upgrades);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x1494b4, 1);
    this.camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 900);
    this.scene.add(new THREE.HemisphereLight(0xfff8e7, 0x1494b4, 1.72));
    const sun = new THREE.DirectionalLight(0xfff4d2, 2.25);
    sun.position.set(46, 96, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -90;
    sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -90;
    this.scene.add(sun);
    this.oceanMat = makeOceanMaterial();
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 72, 72), this.oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.scene.add(this.ocean);
    this.harborMesh = makeHarbor();
    this.scene.add(this.harborMesh);
    this.scene.add(this.shieldRing);
    this.scene.add(this.aimLine);
    this.bind();
    this.resize();
  }

  async start(): Promise<void> {
    await this.models.load();
    this.playerMesh = this.models.clone("ship");
    brightenSails(this.playerMesh);
    this.scene.add(this.playerMesh);
    this.titleShip = this.models.clone("ship");
    brightenSails(this.titleShip);
    this.titleShip.position.set(22, 0, 14);
    this.titleShip.rotation.y = Math.PI * 0.62;
    this.scene.add(this.titleShip);
    const spawn = spawnPoint(this.seed);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.heading = Math.atan2(starterFort(this.seed).y - spawn.y, starterFort(this.seed).x - spawn.x);
    this.stream();
    this.ready = true;
    this.loop();
    this.publishHud(true);
    (window as unknown as { __galewakeReady: boolean }).__galewakeReady = true;
  }

  showTitle(): void {
    this.screen = "title";
    this.docked = false;
    this.paused = false;
    this.onScreen?.(this.screen);
  }

  setProfile(profile: CaptainProfile): void {
    this.profile = profile;
    this.run.maxHull = createRun(profile.upgrades).maxHull;
    this.run.hull = Math.min(this.run.hull, this.run.maxHull);
  }

  play(): void {
    this.docked = false;
    this.paused = false;
    this.screen = "sail";
    if (this.titleShip) this.titleShip.visible = false;
    this.run = createRun(this.profile.upgrades);
    const spawn = spawnPoint(this.seed);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.shieldUntil = grantSpawnShield(performance.now());
    this.iframeUntil = 0;
    this.streak = 0;
    this.fortsConquered = 0;
    this.biomeName = biomeNameAt(this.player.x, this.player.y);
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  sailOut(): void {
    this.docked = false;
    this.screen = "sail";
    const spawn = spawnPoint(this.seed);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.shieldUntil = grantSpawnShield(performance.now());
    this.onScreen?.(this.screen);
  }

  dock(): boolean {
    if (!tryDock(this.player, true)) return false;
    this.docked = true;
    this.player.x = 20;
    this.player.y = 18;
    this.player.heading = Math.PI * 0.85;
    this.player.vx = 0;
    this.player.vy = 0;
    this.screen = "harbor";
    this.onScreen?.(this.screen);
    this.publishHud(true);
    return true;
  }

  bankAll(): number {
    const result = bankRun(this.profile, this.run);
    this.profile = result.profile;
    this.run = result.run;
    audio.play("coin");
    this.onBank?.(result.bankedNow, this.profile);
    this.publishHud(true);
    return result.bankedNow;
  }

  toggleMap(): void {
    if (this.screen === "map") {
      this.screen = this.docked ? "harbor" : "sail";
    } else if (this.screen === "sail" || this.screen === "harbor") {
      this.screen = "map";
    }
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  togglePause(): void {
    if (this.screen !== "sail" && this.screen !== "paused") return;
    this.paused = !this.paused;
    this.screen = this.paused ? "paused" : "sail";
    this.onScreen?.(this.screen);
  }

  fire(): void {
    this.tryFire(performance.now());
  }

  dash(): void {
    this.tryDash(performance.now());
  }

  setStick(x: number, y: number, active: boolean): void {
    this.usingTouch = true;
    this.stick = { x, y, active };
  }

  sailAgain(): void {
    this.play();
  }

  visitShipyard(): void {
    this.player.x = 0;
    this.player.y = 18;
    this.docked = true;
    this.screen = "harbor";
    this.onScreen?.(this.screen);
  }

  getHud(): HudState {
    return this.buildHud();
  }

  debug() {
    const vessels = [
      { role: "player", label: this.profile.handle },
      ...[...this.npcs.values()].filter((npc) => npc.alive).map(() => ({ role: "raider", label: "RAIDER [BOT]" })),
      ...seaLink.sailors.filter((s) => s.handle !== this.profile.handle).map((s) => ({ role: "player-remote", label: s.handle })),
    ];
    return {
      screen: this.screen,
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      aim: this.aim,
      hull: this.run.hull,
      unbanked: this.run.unbankedGold,
      banked: this.profile.bankedGold,
      shieldMs: spawnShieldRemaining(performance.now(), this.shieldUntil),
      docked: this.docked,
      dockReady: inHarborRing(this.player),
      dashReady: dashReady(performance.now(), this.dashReadyAt),
      shots: this.shots.length,
      enemyShots: this.shots.filter((shot) => shot.enemy).length,
      telegraphing: [...this.npcs.values()].some((npc) => isTelegraphing(npc.cycle, performance.now()))
        || [...this.forts.values()].some((fort) => isTelegraphing(fort.cycle, performance.now())),
      pickupRange: pickupRadius(this.profile.upgrades.astrolabe),
      biome: biomeAt(this.player.x, this.player.y).id,
      biomeName: biomeNameAt(this.player.x, this.player.y),
      fortsConquered: this.fortsConquered,
      conqueredVisible: [...this.forts.values()].some((fort) => fort.captured && fort.mesh.visible),
      vessels,
      emptyBoats: vessels.filter((v) => v.role !== "player" && v.role !== "raider" && v.role !== "player-remote").length,
      nearby: {
        forts: this.forts.size,
        loot: [...this.loot.values()].filter((item) => !item.taken).length,
        npcs: [...this.npcs.values()].filter((npc) => npc.alive).length,
      },
      speed: Math.hypot(this.player.vx, this.player.vy),
      dashReadyAt: this.dashReadyAt,
      dashUntil: this.dashUntil,
      lastTelegraphDuration: this.lastTelegraphDuration,
      lastVolleyGap: this.lastVolleyGap,
      lastReloadMs: this.lastReloadMs,
      loot: [...this.loot.values()].filter((item) => !item.taken).map((item) => ({ id: item.id, x: item.x, y: item.y, gold: item.gold })),
      forts: [...this.forts.values()].map((fort) => ({
        id: fort.id,
        name: fort.name,
        x: fort.x,
        y: fort.y,
        hp: fort.hp,
        captured: fort.captured,
        visible: fort.mesh.visible,
      })),
      npcs: [...this.npcs.values()].filter((npc) => npc.alive).map((npc) => ({ id: npc.id, x: npc.x, y: npc.y, kind: npc.kind })),
      enemyShotColors: { halo: "#FF3B30", core: "#FFE066" },
      floaters: this.floaters.map((item) => item.text),
    };
  }

  teleport(x: number, y: number): void {
    this.player.x = x;
    this.player.y = y;
    this.stream();
    this.noteBiome();
  }

  conquerNearestFort(): boolean {
    const fort = [...this.forts.values()].sort(
      (a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y),
    )[0];
    if (!fort || fort.captured) return false;
    this.finishConquer(fort);
    return true;
  }

  forceSink(): void {
    this.run.hull = 0;
    this.sink();
  }

  grantCarried(gold: number): void {
    this.run = addGold(this.run, gold);
    this.publishHud(true);
  }

  nearestLoot(): { id: string; x: number; y: number; gold: number } | null {
    const item = [...this.loot.values()]
      .filter((drop) => !drop.taken)
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    return item ? { id: item.id, x: item.x, y: item.y, gold: item.gold } : null;
  }

  lootById(id: string): { id: string; x: number; y: number; gold: number; taken: boolean } | null {
    const item = this.loot.get(id);
    return item ? { id: item.id, x: item.x, y: item.y, gold: item.gold, taken: item.taken } : null;
  }

  aimAt(x: number, y: number): void {
    this.usingTouch = false;
    this.mouseWorld = { x, y };
    this.aim = Math.atan2(y - this.player.y, x - this.player.x);
  }

  worldToScreen(x: number, y: number): { sx: number; sy: number } {
    return this.worldToScreenPoint(x, y);
  }

  nearestFortPos(): { x: number; y: number; hp: number; captured: boolean } | null {
    const fort = [...this.forts.values()].sort(
      (a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y),
    )[0];
    return fort ? { x: fort.x, y: fort.y, hp: fort.hp, captured: fort.captured } : null;
  }

  nearestRaiderPos(): { x: number; y: number } | null {
    const npc = [...this.npcs.values()].find((item) => item.alive);
    return npc ? { x: npc.x, y: npc.y } : null;
  }

  clearShield(): void {
    this.shieldUntil = 0;
  }

  sampleBiomes(): {
    band: string;
    biome: string;
    silhouettes: string[];
    emptyBoats: number;
    islands: number;
  }[] {
    const samples = [
      { band: "0-280", x: 140, y: 20 },
      { band: "280-650", x: 460, y: -40 },
      { band: "650-1050", x: 860, y: 80 },
      { band: "1050+", x: 1280, y: -120 },
    ];
    return samples.map((sample) => {
      const nearby = collectNearby(this.seed, sample.x, sample.y, 2);
      return {
        band: sample.band,
        biome: biomeAt(sample.x, sample.y).name,
        silhouettes: [...new Set(nearby.islands.map((isle) => isle.silhouette))],
        emptyBoats: nearby.npcs.filter((npc) => npc.kind !== "raider").length,
        islands: nearby.islands.length,
      };
    });
  }

  private bind(): void {
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (event) => {
      this.keys.add(event.key.toLowerCase());
      if (event.key === " " || event.key.toLowerCase() === "e" || event.key.toLowerCase() === "m") event.preventDefault();
      if (event.key.toLowerCase() === "m") this.toggleMap();
      if (event.key.toLowerCase() === "e") this.dock();
      if (event.key === "Shift") this.tryDash(performance.now());
      if (event.key === " ") this.tryFire(performance.now());
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
    this.canvas.addEventListener("pointermove", (event) => {
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.mouseWorld = this.screenToWorld(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") this.usingTouch = true;
      else {
        this.pointer.down = true;
        this.mouseWorld = this.screenToWorld(event.clientX, event.clientY);
        this.tryFire(performance.now());
      }
    });
    this.canvas.addEventListener("pointerup", () => {
      this.pointer.down = false;
    });
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.applyView(Math.min(w, h) < 500 ? 142 : 158);
  }

  private applyView(view: number): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.left = (-view * aspect) / 2;
    this.camera.right = (view * aspect) / 2;
    this.camera.top = view / 2;
    this.camera.bottom = -view / 2;
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.ready && this.screen === "sail" && !this.paused) this.tick(dt);
    this.draw();
    this.publishHud(false);
  };

  private tick(dt: number): void {
    const now = performance.now();
    this.stream();
    this.steer(dt);
    this.moveNpcs(dt, now);
    this.moveShots(dt, now);
    this.collectLoot(dt);
    this.syncMultiplayer();
    this.noteBiome();
    if (now > this.streakUntil) this.streak = 0;
    if (this.run.hull <= 0) this.sink();
  }

  private steer(dt: number): void {
    let ix = 0;
    let iy = 0;
    if (this.keys.has("a") || this.keys.has("arrowleft")) ix -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) ix += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) iy -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) iy += 1;
    if (this.stick.active) {
      ix = this.stick.x;
      iy = this.stick.y;
    }
    const desired = headingFromInput(ix, iy);
    if (desired !== null) this.player.heading = steerToward(this.player.heading, desired, TURN_RATE, dt);
    if (!this.usingTouch) this.aim = desktopAim(this.player, this.mouseWorld);
    else this.aim = mobileAim(this.player, this.player.heading, this.threats());
    const now = performance.now();
    const dashing = now < this.dashUntil;
    const speed = sailStats(this.profile.upgrades.wing).knots * KNOT_TO_SPEED * (dashing ? DASH_MULT : 1);
    const moving = desired !== null || dashing;
    const targetVx = moving ? Math.cos(this.player.heading) * speed : 0;
    const targetVy = moving ? Math.sin(this.player.heading) * speed : 0;
    const blend = 1 - Math.exp(-SAIL_ACCEL * dt);
    this.player.vx += (targetVx - this.player.vx) * blend;
    this.player.vy += (targetVy - this.player.vy) * blend;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    const obstacles: Obstacle[] = [
      ...[...this.isles.values()].map((isle) => ({ id: isle.id, x: isle.x, y: isle.y, radius: isle.radius })),
      ...[...this.forts.values()].map((fort) => ({ id: fort.id, x: fort.x, y: fort.y, radius: fort.radius * 0.72 })),
      { id: "harbor", x: 0, y: 0, radius: 30 },
    ];
    const invuln = spawnShieldActive(now, this.shieldUntil) || now < this.dashUntil;
    const hit = resolveObstacleHit(this.player, obstacles, now, this.iframeUntil, invuln);
    this.player.x = hit.body.x;
    this.player.y = hit.body.y;
    this.player.vx = hit.body.vx || this.player.vx;
    this.player.vy = hit.body.vy || this.player.vy;
    this.iframeUntil = hit.iframeUntil;
    if (hit.damaged) this.hurt("Reef Rocks", 18);
    if (this.pointer.down && !this.usingTouch) this.tryFire(now);
  }

  private threats() {
    const list = [];
    for (const fort of this.forts.values()) {
      if (!fort.captured) list.push({ id: fort.id, x: fort.x, y: fort.y });
    }
    for (const npc of this.npcs.values()) {
      if (npc.alive && npc.kind === "raider") list.push({ id: npc.id, x: npc.x, y: npc.y });
    }
    return list;
  }

  private tryFire(now: number): void {
    if (this.screen !== "sail" || now < this.fireReadyAt) return;
    this.fireReadyAt = now + FIRE_COOLDOWN_MS;
    const damage = cannonStats(this.profile.upgrades.vane).damage;
    for (const shot of symmetricVolley(this.player, this.aim, SHOT_SPEED, 3)) {
      const mesh = makePlayerShot();
      mesh.position.set(shot.x, 1.4, shot.y);
      this.scene.add(mesh);
      this.shots.push({ ...shot, enemy: false, damage, life: SHOT_LIFE, mesh });
    }
    audio.play("cannon");
    this.punch(90, 0.55);
  }

  private tryDash(now: number): void {
    if (this.screen !== "sail" || !dashReady(now, this.dashReadyAt)) return;
    this.dashUntil = now + DASH_DURATION_MS;
    this.dashReadyAt = now + DASH_COOLDOWN_MS;
    this.iframeUntil = Math.max(this.iframeUntil, now + DASH_IFRAMES_MS);
    this.player.vx = Math.cos(this.player.heading) * sailStats(this.profile.upgrades.wing).knots * KNOT_TO_SPEED * DASH_MULT;
    this.player.vy = Math.sin(this.player.heading) * sailStats(this.profile.upgrades.wing).knots * KNOT_TO_SPEED * DASH_MULT;
    audio.play("dash");
    this.punch(110, 0.4);
    for (let i = 0; i < 5; i += 1) this.spawnWake(true);
  }

  private moveNpcs(dt: number, now: number): void {
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      const dist = Math.hypot(this.player.x - npc.x, this.player.y - npc.y);
      if (npc.kind === "raider" && dist < 120) {
        npc.heading = Math.atan2(this.player.y - npc.y, this.player.x - npc.x);
        this.tickEnemyFire(npc, npc.x, npc.y, dist < RAIDER_FIRE_RANGE, now, 12, npc.id);
      } else {
        npc.heading += dt * 0.25;
        if (npc.cycle.phase === "telegraph") npc.cycle = idleCycle();
      }
      const speed = biomeAt(npc.x, npc.y).id === "emerald_atolls" ? 13 : biomeAt(npc.x, npc.y).id === "iron_bastion" ? 9 : 11;
      npc.x += Math.cos(npc.heading) * speed * dt;
      npc.y += Math.sin(npc.heading) * speed * dt;
      npc.mesh.position.set(npc.x, 0, npc.y);
      npc.mesh.rotation.y = -npc.heading + Math.PI / 2;
      flashWhite(npc.mesh, now < npc.flashUntil);
    }
    for (const fort of this.forts.values()) {
      if (fort.captured) {
        fort.cycle = idleCycle();
        continue;
      }
      const dist = Math.hypot(this.player.x - fort.x, this.player.y - fort.y);
      this.tickEnemyFire(fort, fort.x, fort.y, dist < FORT_FIRE_RANGE, now, 14, fort.id);
      flashWhite(fort.mesh, now < fort.flashUntil);
    }
  }

  private tickEnemyFire(
    actor: { cycle: FireCycle; lastFireAt: number },
    x: number,
    y: number,
    inRange: boolean,
    now: number,
    damage: number,
    seedKey: string,
  ): void {
    if (this.screen !== "sail") return;
    if (!inRange) {
      if (actor.cycle.phase === "telegraph") actor.cycle = idleCycle();
      return;
    }
    if (canBeginAim(actor.cycle, now)) {
      const seed = seedKey.length * 17 + Math.floor(now);
      actor.cycle = beginTelegraph(now, this.player.x, this.player.y, volleySize(seed));
      return;
    }
    if (telegraphReady(actor.cycle, now)) {
      const shots = actor.cycle.shotsLeft;
      this.lastTelegraphDuration = Math.max(0, now - (actor.cycle.until - TELEGRAPH_MS));
      if (actor.lastFireAt > 0) this.lastVolleyGap = now - actor.lastFireAt;
      actor.lastFireAt = now;
      for (let i = 0; i < shots; i += 1) {
        const spread = (i - (shots - 1) / 2) * 4;
        this.enemyShot(x, y, actor.cycle.aimX + spread, actor.cycle.aimY - spread, damage);
      }
      const reload = reloadDuration(seedKey.length * 31 + Math.floor(now / 100));
      this.lastReloadMs = reload;
      actor.cycle = afterVolley(now, reload);
    }
  }

  private enemyShot(x: number, y: number, tx: number, ty: number, damage: number): void {
    const aim = Math.atan2(ty - y, tx - x);
    const mesh = makeEnemyShot();
    mesh.position.set(x, 1.4, y);
    this.scene.add(mesh);
    const trail = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff7a45, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    trail.position.set(x, 1.2, y);
    this.scene.add(trail);
    this.shots.push({
      x,
      y,
      vx: Math.cos(aim) * ENEMY_SHOT_SPEED,
      vy: Math.sin(aim) * ENEMY_SHOT_SPEED,
      enemy: true,
      damage,
      life: SHOT_LIFE,
      mesh,
      trail,
    });
    audio.play("cannon");
  }

  private moveShots(dt: number, now: number): void {
    const remain: Shot[] = [];
    for (const shot of this.shots) {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      shot.mesh.position.set(shot.x, 1.4, shot.y);
      if (shot.trail) shot.trail.position.set(shot.x - shot.vx * 0.04, 1.15, shot.y - shot.vy * 0.04);
      let hit = false;
      if (!shot.enemy) {
        for (const fort of this.forts.values()) {
          if (fort.captured) continue;
          if (Math.hypot(shot.x - fort.x, shot.y - fort.y) < fort.radius) {
            fort.hp -= 1;
            fort.flashUntil = now + 140;
            hit = true;
            this.floater(`-${shot.damage}`, fort.x, fort.y, "#fff7d6");
            this.punch(70, 0.35);
            if (fort.hp <= 0) this.finishConquer(fort);
            break;
          }
        }
        if (!hit) {
          for (const npc of this.npcs.values()) {
            if (!npc.alive) continue;
            if (Math.hypot(shot.x - npc.x, shot.y - npc.y) < 7) {
              npc.hp -= 1;
              npc.flashUntil = now + 140;
              hit = true;
              this.floater(`-${shot.damage}`, npc.x, npc.y, "#fff7d6");
              this.punch(70, 0.32);
              if (npc.hp <= 0) {
                npc.alive = false;
                npc.mesh.visible = false;
                this.noteKill();
                const gold = Math.round(npc.gold * streakMultiplier(this.streak));
                this.run = addGold(this.run, gold);
                this.floater(`+${gold} g`, npc.x, npc.y, "#f5b73b");
                if (npc.kind === "raider") this.run.rivalsSunk += 1;
                audio.play("coin");
              }
              break;
            }
          }
        }
      } else if (Math.hypot(shot.x - this.player.x, shot.y - this.player.y) < PLAYER_RADIUS + 1.8) {
        hit = true;
        if (canTakeDamage(now, this.shieldUntil, this.iframeUntil) && now >= this.dashUntil) {
          this.iframeUntil = now + 700;
          this.hurt("Cannon Hit", shot.damage);
        }
      }
      if (hit || shot.life <= 0) {
        if (!hit && shot.life <= 0) {
          audio.play("splash");
          this.splash(shot.x, shot.y);
        }
        this.scene.remove(shot.mesh);
        if (shot.trail) this.scene.remove(shot.trail);
      } else remain.push(shot);
    }
    this.shots = remain;
  }

  private finishConquer(fort: LiveFort): void {
    const next = conquerFort(fort);
    fort.captured = next.captured;
    fort.hp = 0;
    fort.flagFlip = performance.now();
    fort.mesh.visible = true;
    this.run = addGold(this.run, CONQUER_GOLD);
    this.run.fortsRaided += 1;
    this.fortsConquered += 1;
    this.noteKill();
    this.conquerBanner = conquerToast(CONQUER_GOLD);
    this.conquerUntil = performance.now() + 2800;
    this.floater(`+${CONQUER_GOLD} g`, fort.x, fort.y, "#f5b73b");
    this.spawnLootBurst(fort.x + fort.radius * 0.7, fort.y + 8, 80);
    this.celebrate(fort.x, fort.y);
    audio.play("coin");
    this.applyConquerLook(fort);
  }

  private applyConquerLook(fort: LiveFort): void {
    fort.mesh.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material) || !("color" in mesh.material)) return;
      if (mesh.name === "flag") {
        (mesh.material as THREE.MeshStandardMaterial).color.set("#f5b73b");
        mesh.scale.set(1.15, 1.15, 1);
      }
      if (mesh.name === "roof") {
        (mesh.material as THREE.MeshStandardMaterial).color.set("#2dd4bf");
      }
      if (mesh.name === "conquer-ring" && "opacity" in mesh.material) {
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
      }
    });
    const bar = fort.mesh.getObjectByName("hp-bar");
    if (bar) bar.visible = false;
  }

  private spawnLootBurst(x: number, y: number, gold: number): void {
    const id = `loot:conquer:${x.toFixed(1)}:${y.toFixed(1)}:${gold}`;
    if (this.loot.has(id)) return;
    const mesh = this.models.clone("chest");
    mesh.position.set(x, 0, y);
    this.scene.add(mesh);
    this.loot.set(id, { id, x, y, gold, kind: "crate", taken: false, mesh });
  }

  private collectLoot(dt: number): void {
    const level = this.profile.upgrades.astrolabe;
    const snap = snapRadius(level);
    for (const item of this.loot.values()) {
      if (item.taken) continue;
      const pulled = magnetPull(item, this.player, dt, snap);
      item.x = pulled.x;
      item.y = pulled.y;
      item.mesh.position.set(item.x, 0, item.y);
      if (canCollect(item, this.player, level)) {
        item.taken = true;
        item.mesh.visible = false;
        this.run = addGold(this.run, item.gold);
        this.floater(`+${item.gold} g`, item.x, item.y, "#f5b73b");
        audio.play("coin");
      }
    }
  }

  private hurt(source: string, amount: number): void {
    this.run.hull = Math.max(0, this.run.hull - 1);
    this.damageText = `${source}  -1 ♥`;
    this.damageUntil = performance.now() + 900;
    this.playerFlashUntil = performance.now() + 140;
    this.floater(`-${amount}`, this.player.x, this.player.y, "#fb7185");
    this.punch(140, 0.7);
    audio.play("hurt");
  }

  private sink(): void {
    const lost = this.run.unbankedGold;
    const fortsRaided = this.run.fortsRaided;
    const rivalsSunk = this.run.rivalsSunk;
    const startedAt = this.run.startedAt;
    const result = sinkRun(this.profile, this.run);
    this.sunkLost = lost;
    this.profile = result.profile;
    this.run = { ...result.run, fortsRaided, rivalsSunk, startedAt };
    this.screen = "sunk";
    this.onScreen?.(this.screen);
    this.onSink?.(lost, this.profile);
    this.publishHud(true);
  }

  private stream(): void {
    const focusX = this.screen === "title" || this.screen === "harbor" || this.screen === "sunk" ? 0 : this.player.x;
    const focusY = this.screen === "title" || this.screen === "harbor" || this.screen === "sunk" ? 0 : this.player.y;
    const needed = new Set(chunksAround(focusX, focusY, STREAM_RADIUS).map((c) => `${c.cx},${c.cy}`));
    for (const cell of chunksAround(focusX, focusY, STREAM_RADIUS)) {
      const key = `${cell.cx},${cell.cy}`;
      if (this.loaded.has(key)) continue;
      this.loaded.add(key);
      const chunk = generateChunk(this.seed, cell.cx, cell.cy);
      for (const isle of chunk.islands) this.spawnIsle(isle);
      for (const fort of chunk.forts) this.spawnFort(fort);
      for (const drop of chunk.loot) this.spawnLoot(drop);
      for (const npc of chunk.npcs) this.spawnNpc(npc);
    }
    for (const key of [...this.loaded]) {
      if (needed.has(key)) continue;
      this.loaded.delete(key);
      this.unloadChunk(key);
    }
  }

  private unloadChunk(key: string): void {
    const drop = <T extends { mesh: THREE.Object3D; x: number; y: number }>(map: Map<string, T>) => {
      for (const [id, item] of map) {
        const chunk = `${chunkCoord(item.x)},${chunkCoord(item.y)}`;
        if (chunk !== key) continue;
        this.scene.remove(item.mesh);
        map.delete(id);
      }
    };
    drop(this.isles);
    drop(this.forts);
    drop(this.loot);
    drop(this.npcs);
  }

  private spawnIsle(isle: IslandProp): void {
    if (this.isles.has(isle.id)) return;
    const mesh = makeIsland(isle.radius, isle.kind === "reef", isle.silhouette, isle.hillScale);
    mesh.position.set(isle.x, 0, isle.y);
    this.scene.add(mesh);
    this.isles.set(isle.id, { ...isle, mesh });
  }

  private spawnFort(fort: FortProp): void {
    if (this.forts.has(fort.id)) return;
    const mesh = makeFort(this.models, fort.radius, fort.stars);
    mesh.position.set(fort.x, 0, fort.y);
    this.scene.add(mesh);
    this.forts.set(fort.id, { ...fort, captured: false, mesh, cycle: idleCycle(), flashUntil: 0, flagFlip: 0, lastFireAt: 0 });
  }

  private spawnLoot(drop: LootProp): void {
    if (this.loot.has(drop.id)) return;
    const mesh = this.models.clone(drop.kind === "barrel" ? "barrel" : "chest");
    mesh.position.set(drop.x, 0, drop.y);
    this.scene.add(mesh);
    this.loot.set(drop.id, { ...drop, taken: false, mesh });
  }

  private spawnNpc(npc: NpcProp): void {
    if (this.npcs.has(npc.id)) return;
    const mesh = this.models.clone("ship");
    tintShip(mesh, 0x7f1d1d);
    const label = makeLabelSprite("RAIDER [BOT]", "#7f1d1d", "#fff1f2");
    mesh.add(label);
    mesh.position.set(npc.x, 0, npc.y);
    this.scene.add(mesh);
    this.npcs.set(npc.id, { ...npc, maxHp: npc.hp, alive: true, mesh, cycle: idleCycle(), flashUntil: 0, lastFireAt: 0 });
  }

  private syncMultiplayer(): void {
    seaLink.sendState({
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      speed: Math.hypot(this.player.vx, this.player.vy),
      gold: this.run.unbankedGold,
      zone: 1,
      wake: [],
      pennant: this.run.unbankedGold > 200,
    });
    const seen = new Set<string>();
    for (const sailor of seaLink.sailors) {
      if (sailor.handle === this.profile.handle) continue;
      seen.add(sailor.id);
      let mesh = this.remote.get(sailor.id);
      if (!mesh) {
        mesh = this.models.clone("ship");
        brightenSails(mesh);
        mesh.add(makeLabelSprite(sailor.handle, "#0e7490", "#ecfeff"));
        this.scene.add(mesh);
        this.remote.set(sailor.id, mesh);
      }
      mesh.position.set(sailor.x, 0, sailor.y);
      mesh.rotation.y = -sailor.heading + Math.PI / 2;
    }
    for (const [id, mesh] of this.remote) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        this.remote.delete(id);
      }
    }
  }

  private draw(): void {
    const now = performance.now();
    const timeUniform = this.oceanMat.uniforms.uTime;
    if (timeUniform) timeUniform.value = now / 1000;
    const scenic = this.screen === "title" || this.screen === "harbor" || this.screen === "sunk";
    const short = Math.min(window.innerWidth, window.innerHeight) < 500;
    const harborView = this.screen === "harbor" || this.screen === "sunk";
    const view = harborView ? (short ? 176 : 214) : short ? 142 : 158;
    this.applyView(view);
    const camX = this.screen === "title" ? 38 : harborView ? (short ? -2 : -10) : scenic ? -6 : this.player.x;
    const camY = this.screen === "title" ? 6 : harborView ? (short ? 124 : 102) : scenic ? 28 : this.player.y;
    const shake = now < this.shakeUntil ? this.shakeAmp : 0;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    this.ocean.position.set(camX, 0, camY);
    this.camera.position.set(camX - 6 + sx, scenic ? 58 : 74, camY + (scenic ? 68 : 58) + sy);
    this.camera.lookAt(camX + sx, 3, camY + sy);
    if (this.titleShip) this.titleShip.visible = this.screen === "title";
    if (this.playerMesh) {
      this.playerMesh.position.set(this.player.x, 0, this.player.y);
      this.playerMesh.rotation.y = -this.player.heading + Math.PI / 2;
      const flash = flashing(now, this.iframeUntil);
      this.playerMesh.visible = this.screen !== "title" && (!flash || Math.floor(now / 80) % 2 === 0);
      flashWhite(this.playerMesh, now < this.playerFlashUntil);
    }
    for (const fort of this.forts.values()) {
      fort.mesh.visible = true;
      const bar = fort.mesh.getObjectByName("hp-bar");
      if (bar) {
        bar.visible = !fort.captured;
        bar.scale.x = Math.max(0.08, fort.hp / Math.max(1, fort.maxHp));
      }
      if (fort.captured && fort.flagFlip) {
        const flag = fort.mesh.getObjectByName("flag");
        if (flag) {
          const t = Math.min(1, (now - fort.flagFlip) / 700);
          flag.position.y = (flag.userData.baseY as number | undefined) ?? flag.position.y;
          if (flag.userData.baseY === undefined) flag.userData.baseY = flag.position.y;
          flag.position.y = (flag.userData.baseY as number) - 2.2 * (1 - t) + Math.sin(t * Math.PI) * 0.4;
          flag.rotation.y = (1 - t) * Math.PI;
        }
      }
    }
    this.drawTelegraphs(now);
    this.shieldRing.position.set(this.player.x, 0.3, this.player.y);
    this.shieldRing.visible = spawnShieldActive(now, this.shieldUntil) && this.screen === "sail";
    if (scenic) this.stream();
    this.aimLine.position.set(
      this.player.x + Math.cos(this.aim) * 16,
      0.22,
      this.player.y + Math.sin(this.aim) * 16,
    );
    this.aimLine.visible = this.screen === "sail";
    this.aimLine.rotation.set(-Math.PI / 2, 0, -this.aim);
    if (Math.hypot(this.player.vx, this.player.vy) > 4 && this.wakes.length < 28) this.spawnWake(now < this.dashUntil);
    for (const wake of this.wakes) {
      const mat = wake.material as THREE.MeshBasicMaterial;
      mat.opacity *= 0.96;
    }
    this.wakes = this.wakes.filter((wake) => {
      const mat = wake.material as THREE.MeshBasicMaterial;
      if (mat.opacity < 0.04) {
        this.scene.remove(wake);
        return false;
      }
      return true;
    });
    this.bursts = this.bursts.filter((burst) => {
      const mat = burst.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity *= 0.9;
      burst.mesh.scale.multiplyScalar(1.04);
      if (now > burst.until) {
        this.scene.remove(burst.mesh);
        return false;
      }
      return true;
    });
    this.floaters = this.floaters.filter((item) => now < item.until);
    this.renderer.render(this.scene, this.camera);
  }

  private drawTelegraphs(now: number): void {
    for (const mesh of this.telegraphs) this.scene.remove(mesh);
    this.telegraphs = [];
    if (this.screen !== "sail") return;
    const paint = (x: number, y: number, cycle: FireCycle) => {
      if (!isTelegraphing(cycle, now)) return;
      const dx = cycle.aimX - x;
      const dy = cycle.aimY - y;
      const len = Math.hypot(dx, dy) || 1;
      const mesh = makeTelegraph();
      mesh.scale.set(1, len, 1);
      mesh.position.set(x + dx / 2, 0.22, y + dy / 2);
      mesh.rotation.set(-Math.PI / 2, 0, -Math.atan2(dy, dx) + Math.PI / 2);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + Math.sin(now / 70) * 0.3;
      this.scene.add(mesh);
      this.telegraphs.push(mesh);
    };
    for (const npc of this.npcs.values()) if (npc.alive) paint(npc.x, npc.y, npc.cycle);
    for (const fort of this.forts.values()) if (!fort.captured) paint(fort.x, fort.y, fort.cycle);
  }

  private spawnWake(dashing: boolean): void {
    const wake = makeWake();
    if (dashing) wake.scale.multiplyScalar(1.35);
    wake.position.set(
      this.player.x - Math.cos(this.player.heading) * 8,
      0.12,
      this.player.y - Math.sin(this.player.heading) * 8,
    );
    this.scene.add(wake);
    this.wakes.push(wake);
  }

  private splash(x: number, y: number): void {
    const mesh = makeSplashBurst();
    mesh.position.set(x, 0.18, y);
    this.scene.add(mesh);
    this.bursts.push({ mesh, until: performance.now() + 420 });
  }

  private celebrate(x: number, y: number): void {
    for (let i = 0; i < 8; i += 1) {
      const mesh = makeSplashBurst();
      mesh.position.set(x + (Math.random() - 0.5) * 16, 0.3, y + (Math.random() - 0.5) * 16);
      this.scene.add(mesh);
      this.bursts.push({ mesh, until: performance.now() + 700 });
    }
  }

  private punch(ms: number, amp: number): void {
    this.shakeUntil = performance.now() + ms;
    this.shakeAmp = amp;
  }

  private floater(text: string, x: number, y: number, color: string): void {
    this.floaters.push({ text, x, y, color, until: performance.now() + 900 });
  }

  private noteKill(): void {
    const now = performance.now();
    this.streak = now < this.streakUntil ? this.streak + 1 : 1;
    this.streakUntil = now + STREAK_WINDOW_MS;
  }

  private noteBiome(): void {
    const name = biomeNameAt(this.player.x, this.player.y);
    if (name !== this.biomeName) {
      this.biomeName = name;
      this.regionToast = `Entering ${name}`;
      this.regionUntil = performance.now() + 2600;
    }
  }

  private screenToWorld(cx: number, cy: number): { x: number; y: number } {
    const ndc = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    ray.ray.intersectPlane(plane, hit);
    return { x: hit.x, y: hit.z };
  }

  private worldToScreenPoint(x: number, y: number): { sx: number; sy: number } {
    const v = new THREE.Vector3(x, 4, y).project(this.camera);
    return {
      sx: (v.x * 0.5 + 0.5) * window.innerWidth,
      sy: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  private nearestFort(): { name: string; dist: number } {
    let best = { name: "Open Sea", dist: 9999 };
    for (const fort of this.forts.values()) {
      if (fort.captured) continue;
      const dist = Math.hypot(fort.x - this.player.x, fort.y - this.player.y);
      if (dist < best.dist) best = { name: fort.name, dist };
    }
    return best;
  }

  private buildHud(): HudState {
    const now = performance.now();
    const fort = this.nearestFort();
    const radar = [
      { x: 0, y: 0, kind: "harbor" },
      ...[...this.forts.values()].map((f) => ({ x: f.x, y: f.y, kind: f.captured ? "conquered" : "fort" })),
      ...[...this.npcs.values()].filter((n) => n.alive).map((n) => ({ x: n.x, y: n.y, kind: "raider" })),
      ...[...this.loot.values()].filter((item) => !item.taken).map((item) => ({ x: item.x, y: item.y, kind: "loot" })),
      ...seaLink.sailors.filter((s) => s.handle !== this.profile.handle).map((s) => ({ x: s.x, y: s.y, kind: "player" })),
    ];
    return {
      screen: this.screen,
      hull: this.run.hull,
      maxHull: this.run.maxHull,
      banked: this.profile.bankedGold,
      unbanked: this.run.unbankedGold,
      shieldMs: spawnShieldRemaining(now, this.shieldUntil),
      iframe: flashing(now, this.iframeUntil),
      dockReady: inHarborRing(this.player, HARBOR_DOCK_RADIUS),
      dashRatio: dashCooldownRatio(now, this.dashReadyAt),
      muted: audio.isMuted(),
      paused: this.paused,
      objective: fort.dist < 900 ? `⚔️ ${fort.name}  ${Math.round(fort.dist)}m` : "⚓ Open Sea",
      fortName: fort.name,
      fortDist: fort.dist,
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      aim: this.aim,
      live: Math.max(seaLink.live, 1),
      damageText: now < this.damageUntil ? this.damageText : "",
      sunkLost: this.sunkLost,
      runMs: Date.now() - this.run.startedAt,
      fortsRaided: this.run.fortsRaided,
      rivalsSunk: this.run.rivalsSunk,
      streak: this.streak,
      streakMult: streakMultiplier(this.streak),
      biomeName: this.biomeName,
      regionToast: now < this.regionUntil ? this.regionToast : "",
      conquerToast: now < this.conquerUntil ? this.conquerBanner : "",
      fortsConquered: this.fortsConquered,
      pickupRange: magnetStats(this.profile.upgrades.astrolabe).range,
      floaters: this.floaters.map((item) => ({ ...this.worldToScreenPoint(item.x, item.y), text: item.text, color: item.color })),
      radar,
      chart: {
        forts: [...this.forts.values()],
        rivals: [
          ...[...this.npcs.values()].filter((n) => n.alive && n.kind === "raider").map((n) => ({ x: n.x, y: n.y })),
          ...seaLink.sailors.filter((s) => s.handle !== this.profile.handle).map((s) => ({ x: s.x, y: s.y })),
        ],
        loot: [...this.loot.values()].filter((item) => !item.taken).map((item) => ({ x: item.x, y: item.y })),
      },
    };
  }

  private publishHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHud < 80) return;
    this.lastHud = now;
    this.onHud?.(this.buildHud());
  }
}

import * as THREE from "three";
import { audio } from "../audio/audio";
import {
  DASH_COOLDOWN_MS,
  DASH_DURATION_MS,
  DASH_MULT,
  FIRE_COOLDOWN_MS,
  FORT_FIRE_RANGE,
  HARBOR_DOCK_RADIUS,
  KNOT_TO_SPEED,
  PLAYER_RADIUS,
  RAIDER_FIRE_RANGE,
  SHOT_LIFE,
  SHOT_SPEED,
  STREAM_RADIUS,
  TURN_RATE,
} from "../core/constants";
import { desktopAim, mobileAim, symmetricVolley } from "../core/aiming";
import { chunkCoord, chunksAround, generateChunk, spawnPoint, starterFort } from "../core/chunks";
import { flashing, resolveObstacleHit, type Obstacle } from "../core/collision";
import { dashCooldownRatio, dashReady, headingFromInput, magnetPull, steerToward } from "../core/combat";
import { inHarborRing, tryDock } from "../core/docking";
import { addGold, bankRun, createRun, sinkRun } from "../core/economy";
import { seasonFromDate } from "../core/season";
import { canTakeDamage, grantSpawnShield, spawnShieldActive, spawnShieldRemaining } from "../core/shield";
import type { CaptainProfile, FortProp, IslandProp, LootProp, NpcProp, RunState, ScreenId } from "../core/types";
import { cannonStats, magnetStats, sailStats } from "../core/upgrades";
import { seaLink } from "../net/harbor";
import {
  ModelBank,
  makeAimLine,
  makeFort,
  makeHarbor,
  makeIsland,
  makeOceanMaterial,
  makeShieldRing,
  makeWake,
  tintShip,
} from "./models";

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
  radar: { x: number; y: number; kind: string }[];
  chart: {
    forts: FortProp[];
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
  mesh: THREE.Mesh;
}

interface LiveNpc extends NpcProp {
  maxHp: number;
  fireAt: number;
  alive: boolean;
  mesh: THREE.Object3D;
}

interface LiveFort extends FortProp {
  fireAt: number;
  captured: boolean;
  mesh: THREE.Group;
}

interface LiveLoot extends LootProp {
  taken: boolean;
  mesh: THREE.Object3D;
}

interface LiveIsle extends IslandProp {
  mesh: THREE.Object3D;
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
  private lastHud = 0;
  private ready = false;

  constructor(canvas: HTMLCanvasElement, profile: CaptainProfile) {
    this.canvas = canvas;
    this.profile = profile;
    this.run = createRun(profile.upgrades);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x1aa0b8, 1);
    this.camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 900);
    this.scene.add(new THREE.HemisphereLight(0xfff6de, 0x1aa0b8, 1.45));
    const sun = new THREE.DirectionalLight(0xfff1c9, 1.85);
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
    this.scene.add(this.playerMesh);
    this.titleShip = this.models.clone("ship");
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
    this.shieldUntil = grantSpawnShield(performance.now());
    this.iframeUntil = 0;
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
      nearby: {
        forts: this.forts.size,
        loot: [...this.loot.values()].filter((item) => !item.taken).length,
        npcs: [...this.npcs.values()].filter((npc) => npc.alive).length,
      },
    };
  }

  teleport(x: number, y: number): void {
    this.player.x = x;
    this.player.y = y;
    this.stream();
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
    if (moving) {
      this.player.vx = Math.cos(this.player.heading) * speed;
      this.player.vy = Math.sin(this.player.heading) * speed;
    } else {
      this.player.vx *= 0.86;
      this.player.vy *= 0.86;
    }
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    const obstacles: Obstacle[] = [
      ...[...this.isles.values()].map((isle) => ({ id: isle.id, x: isle.x, y: isle.y, radius: isle.radius })),
      ...[...this.forts.values()].map((fort) => ({ id: fort.id, x: fort.x, y: fort.y, radius: fort.radius * 0.72 })),
      { id: "harbor", x: 0, y: 0, radius: 30 },
    ];
    const invuln = spawnShieldActive(now, this.shieldUntil);
    const hit = resolveObstacleHit(this.player, obstacles, now, this.iframeUntil, invuln);
    this.player.x = hit.body.x;
    this.player.y = hit.body.y;
    this.player.vx = hit.body.vx || this.player.vx;
    this.player.vy = hit.body.vy || this.player.vy;
    this.iframeUntil = hit.iframeUntil;
    if (hit.damaged) this.hurt("Reef Rocks");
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
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x1f2937 }),
      );
      mesh.position.set(shot.x, 1.4, shot.y);
      this.scene.add(mesh);
      this.shots.push({ ...shot, enemy: false, damage, life: SHOT_LIFE, mesh });
    }
    audio.play("cannon");
  }

  private tryDash(now: number): void {
    if (this.screen !== "sail" || !dashReady(now, this.dashReadyAt)) return;
    this.dashUntil = now + DASH_DURATION_MS;
    this.dashReadyAt = now + DASH_COOLDOWN_MS;
    audio.play("dash");
  }

  private moveNpcs(dt: number, now: number): void {
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      const dist = Math.hypot(this.player.x - npc.x, this.player.y - npc.y);
      if (npc.kind === "raider" && dist < 110) {
        npc.heading = Math.atan2(this.player.y - npc.y, this.player.x - npc.x);
        if (dist < RAIDER_FIRE_RANGE && now >= npc.fireAt && this.screen === "sail") {
          npc.fireAt = now + 1400;
          this.enemyShot(npc.x, npc.y, this.player.x, this.player.y, 12);
        }
      } else {
        npc.heading += dt * 0.25;
      }
      const speed = npc.kind === "raider" ? 11 : 7;
      npc.x += Math.cos(npc.heading) * speed * dt;
      npc.y += Math.sin(npc.heading) * speed * dt;
      npc.mesh.position.set(npc.x, 0, npc.y);
      npc.mesh.rotation.y = -npc.heading + Math.PI / 2;
    }
    for (const fort of this.forts.values()) {
      if (fort.captured) continue;
      const dist = Math.hypot(this.player.x - fort.x, this.player.y - fort.y);
      if (dist < FORT_FIRE_RANGE && now >= fort.fireAt && this.screen === "sail") {
        fort.fireAt = now + 1600;
        this.enemyShot(fort.x, fort.y, this.player.x, this.player.y, 14);
      }
    }
  }

  private enemyShot(x: number, y: number, tx: number, ty: number, damage: number): void {
    const aim = Math.atan2(ty - y, tx - x);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d }),
    );
    mesh.position.set(x, 1.4, y);
    this.scene.add(mesh);
    this.shots.push({
      x,
      y,
      vx: Math.cos(aim) * (SHOT_SPEED * 0.82),
      vy: Math.sin(aim) * (SHOT_SPEED * 0.82),
      enemy: true,
      damage,
      life: SHOT_LIFE,
      mesh,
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
      let hit = false;
      if (!shot.enemy) {
        for (const fort of this.forts.values()) {
          if (fort.captured) continue;
          if (Math.hypot(shot.x - fort.x, shot.y - fort.y) < fort.radius) {
            fort.hp -= 1;
            hit = true;
            if (fort.hp <= 0) {
              fort.captured = true;
              this.run = addGold(this.run, fort.vaultGold);
              this.run.fortsRaided += 1;
              audio.play("coin");
            }
            break;
          }
        }
        if (!hit) {
          for (const npc of this.npcs.values()) {
            if (!npc.alive) continue;
            if (Math.hypot(shot.x - npc.x, shot.y - npc.y) < 7) {
              npc.hp -= 1;
              hit = true;
              if (npc.hp <= 0) {
                npc.alive = false;
                npc.mesh.visible = false;
                this.run = addGold(this.run, npc.gold);
                if (npc.kind === "raider") this.run.rivalsSunk += 1;
                audio.play("coin");
              }
              break;
            }
          }
        }
      } else if (Math.hypot(shot.x - this.player.x, shot.y - this.player.y) < PLAYER_RADIUS + 1.4) {
        hit = true;
        if (canTakeDamage(now, this.shieldUntil, this.iframeUntil)) {
          this.iframeUntil = now + 700;
          this.hurt("Cannon Hit");
        }
      }
      if (hit || shot.life <= 0) {
        if (!hit && shot.life <= 0) audio.play("splash");
        this.scene.remove(shot.mesh);
      } else remain.push(shot);
    }
    this.shots = remain;
  }

  private collectLoot(dt: number): void {
    const range = magnetStats(this.profile.upgrades.astrolabe).range;
    for (const item of this.loot.values()) {
      if (item.taken) continue;
      const pulled = magnetPull(item, this.player, dt, range);
      item.x = pulled.x;
      item.y = pulled.y;
      item.mesh.position.set(item.x, 0, item.y);
      if (Math.hypot(item.x - this.player.x, item.y - this.player.y) < 9) {
        item.taken = true;
        item.mesh.visible = false;
        this.run = addGold(this.run, item.gold);
        audio.play("coin");
      }
    }
  }

  private hurt(source: string): void {
    this.run.hull = Math.max(0, this.run.hull - 1);
    this.damageText = `${source}  -1 ♥`;
    this.damageUntil = performance.now() + 900;
    audio.play("hurt");
  }

  private sink(): void {
    const lost = this.run.unbankedGold;
    const result = sinkRun(this.profile, this.run);
    this.sunkLost = lost;
    this.profile = result.profile;
    this.run = result.run;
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
    const mesh = makeIsland(isle.radius, isle.kind === "reef");
    mesh.position.set(isle.x, 0, isle.y);
    this.scene.add(mesh);
    this.isles.set(isle.id, { ...isle, mesh });
  }

  private spawnFort(fort: FortProp): void {
    if (this.forts.has(fort.id)) return;
    const mesh = makeFort(this.models, fort.radius);
    mesh.position.set(fort.x, 0, fort.y);
    this.scene.add(mesh);
    this.forts.set(fort.id, { ...fort, fireAt: 0, captured: false, mesh });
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
    const mesh = this.models.clone(npc.kind === "raider" ? "ship" : "boat");
    if (npc.kind === "raider") tintShip(mesh, 0x7f1d1d);
    mesh.position.set(npc.x, 0, npc.y);
    this.scene.add(mesh);
    this.npcs.set(npc.id, { ...npc, maxHp: npc.hp, fireAt: 0, alive: true, mesh });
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
    this.ocean.position.set(camX, 0, camY);
    this.camera.position.set(camX - 6, scenic ? 58 : 74, camY + (scenic ? 68 : 58));
    this.camera.lookAt(camX, 3, camY);
    if (this.titleShip) this.titleShip.visible = this.screen === "title";
    if (this.playerMesh) {
      this.playerMesh.position.set(this.player.x, 0, this.player.y);
      this.playerMesh.rotation.y = -this.player.heading + Math.PI / 2;
      const flash = flashing(now, this.iframeUntil);
      this.playerMesh.visible = this.screen !== "title" && (!flash || Math.floor(now / 80) % 2 === 0);
    }
    for (const fort of this.forts.values()) {
      const bar = fort.mesh.getObjectByName("hp-bar");
      if (bar) bar.scale.x = Math.max(0.08, fort.hp / Math.max(1, fort.maxHp));
      fort.mesh.visible = !fort.captured;
    }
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
    if (Math.hypot(this.player.vx, this.player.vy) > 4 && this.wakes.length < 18) {
      const wake = makeWake();
      wake.position.set(this.player.x - Math.cos(this.player.heading) * 8, 0.12, this.player.y - Math.sin(this.player.heading) * 8);
      this.scene.add(wake);
      this.wakes.push(wake);
    }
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
    this.renderer.render(this.scene, this.camera);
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
      ...[...this.forts.values()].filter((f) => !f.captured).map((f) => ({ x: f.x, y: f.y, kind: "fort" })),
      ...[...this.npcs.values()].filter((n) => n.alive).map((n) => ({ x: n.x, y: n.y, kind: n.kind })),
      ...seaLink.sailors.map((s) => ({ x: s.x, y: s.y, kind: "rival" })),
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
      radar,
      chart: {
        forts: [...this.forts.values()].filter((f) => !f.captured),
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

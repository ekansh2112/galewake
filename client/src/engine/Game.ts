import * as THREE from "three";
import { audio } from "../audio/audio";
import {
  buildArchipelago,
  clampToWorld,
  regionAt,
  regionPalette,
  spawnPoint,
  type ArchipelagoWorld,
  type NpcRole,
  type RegionId,
} from "../core/archipelago";
import { biomeAt, biomeNameAt } from "../core/biomes";
import { displayHandle, emoteByKey, emoteByText } from "../core/emotes";
import { shouldShowBeacon, shouldShowBossBar, targetOnScreen } from "../core/hud";
import { streamAngle, streamLength, streamMidpoint, windBoostAt, windStreamAt } from "../core/wind";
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
  BUOY_DOCK_RADIUS,
  DASH_DURATION_MS,
  DASH_IFRAMES_MS,
  DASH_MULT,
  FIRE_COOLDOWN_MS,
  FORT_FIRE_RANGE,
  HARBOR_DOCK_RADIUS,
  HARBOR_NEAR_RADIUS,
  HIT_STOP_MS,
  KNOT_TO_SPEED,
  PLAYER_RADIUS,
  RAIDER_FIRE_RANGE,
  SAIL_ACCEL,
  SHOT_LIFE,
  SHOT_SPEED,
  SINK_ANIM_MS,
  WHIRLPOOL_RADIUS,
  WHIRLPOOL_X,
  WHIRLPOOL_Y,
} from "../core/constants";
import { bankBeacon, chainMultiplier, nextChainContract } from "../core/chain";
import { comboLabel, comboMultiplier, nextCombo } from "../core/combo";
import { addGaleCharge, GALE_DAMAGE, GALE_RADIUS, GALE_SURGE_MS, galeReady, spendGale } from "../core/gale";
import { classVolleyCount, shipClassById, unlockShip, type ShipClassId } from "../core/ships";
import {
  contractBriefing,
  contractObjective,
  harborContracts,
  noteBounty,
  noteRelic,
  noteSiege,
  startContract,
  type ContractDef,
  type ContractProgress,
} from "../core/contracts";
import { applyCannonHit, applyHeartHit } from "../core/damage";
import { applyGoldMultiplier, timeOfDay } from "../core/daynight";
import { desktopAim, mobileAim, symmetricVolley } from "../core/aiming";
import { flashing, resolveObstacleHit, type Obstacle } from "../core/collision";
import { dashCooldownRatio, dashReady, headingFromInput, steerToward } from "../core/combat";
import { inHarborRing, tryDock } from "../core/docking";
import { addGold, bankRun, createRun, sinkRun } from "../core/economy";
import { conquerFort, conquerToast, fortReward } from "../core/forts";
import { canCollect, magnetPull, pickupRadius, snapRadius } from "../core/loot";
import {
  applyPerk,
  chainSlow,
  dashCooldownMs,
  draftPerks,
  emptyPerks,
  hasPerk,
  pickupBonus,
  sailMultiplier,
  type PerkDef,
  type PerkId,
  type RunPerks,
} from "../core/perks";
import { seasonFromDate } from "../core/season";
import { canTakeDamage, grantSpawnShield, spawnShieldActive, spawnShieldRemaining } from "../core/shield";
import type { CaptainProfile, FortProp, IslandProp, LootProp, RunState, ScreenId } from "../core/types";
import { cannonStats, magnetStats, sailStats } from "../core/upgrades";
import {
  emptyVoyageMemory,
  rememberCollected,
  rememberConquered,
  rememberSunk,
  type VoyageMemory,
} from "../core/voyage";
import { seaLink } from "../net/harbor";
import {
  ModelBank,
  brightenSails,
  flashWhite,
  makeAimLine,
  makeBird,
  makeBossAura,
  makeBrazier,
  makeBuoy,
  makeCaptureRing,
  makeCitadelArch,
  makeCurrentRibbon,
  makeCyanWake,
  makeDock,
  dressRemoteSailor,
  makeKrakenTelegraph,
  makeKrakenTentacle,
  makeRepairCrate,
  makeWindStream,
  makeEmber,
  makeEnemyShot,
  makeFort,
  makeGaleRing,
  makeGoldSpark,
  makeHarbor,
  makeIsland,
  makeKeg,
  makeLabelSprite,
  makeLighthouseBeam,
  makeMine,
  makeMistRing,
  makeMortarTarget,
  makeMuzzleFlash,
  makeOceanMaterial,
  makePalmCluster,
  makePlayerShot,
  makeRelicRing,
  makeSeaStack,
  makeShieldRing,
  makeSkullBanner,
  makeSplashBurst,
  makeSplinter,
  makeTelegraph,
  makeVolcano,
  makeWake,
  makeWhirlpool,
  makeWreckRibs,
  dressShipClass,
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
  nearHarbor: boolean;
  dashRatio: number;
  muted: boolean;
  paused: boolean;
  usingTouch: boolean;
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
  comboLabel: string;
  galeCharge: number;
  galeReady: boolean;
  shipClass: ShipClassId;
  chainIndex: number;
  chainMult: number;
  touchUi: boolean;
  biomeName: string;
  regionToast: string;
  conquerToast: string;
  fortsConquered: number;
  pickupRange: number;
  timeLabel: string;
  goldMult: number;
  perks: PerkId[];
  perkDraft: PerkDef[];
  contracts: ContractDef[];
  activeContract: ContractProgress | null;
  waypoint: { x: number; y: number; name: string } | null;
  mapCenter: { x: number; y: number };
  beacon: { sx: number; sy: number; angle: number; dist: number; icon: string } | null;
  boss: { name: string; hp: number; maxHp: number } | null;
  windStream: string;
  pvp: boolean;
  speech: { id: string; text: string; sx: number; sy: number }[];
  salvageLabel: string;
  briefing: string;
  floaters: { text: string; sx: number; sy: number; color: string }[];
  radar: { x: number; y: number; kind: string }[];
  chart: {
    forts: (FortProp & { captured?: boolean })[];
    rivals: { x: number; y: number }[];
    loot: { x: number; y: number }[];
    landmarks: { x: number; y: number; name: string; kind: string }[];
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
  mortar?: boolean;
  tx?: number;
  ty?: number;
}

interface LiveNpc {
  id: string;
  name: string;
  role: NpcRole;
  kind: "raider" | "merchant";
  region: RegionId;
  x: number;
  y: number;
  heading: number;
  hp: number;
  maxHp: number;
  gold: number;
  bounty: boolean;
  alive: boolean;
  slowUntil: number;
  mesh: THREE.Object3D;
  cycle: FireCycle;
  flashUntil: number;
  lastFireAt: number;
  homeX: number;
  homeY: number;
  sinkUntil: number;
}

interface LiveFort extends FortProp {
  region: RegionId;
  captured: boolean;
  breached: boolean;
  captureMs: number;
  mesh: THREE.Group;
  cycle: FireCycle;
  flashUntil: number;
  flagFlip: number;
  lastFireAt: number;
  captureRing?: THREE.Mesh;
}

interface LiveLoot extends LootProp {
  taken: boolean;
  region?: RegionId;
  mesh: THREE.Object3D;
  salvageMs: number;
  salvageFrom: number;
  ring?: THREE.Mesh;
}

interface LiveIsle extends IslandProp {
  mesh: THREE.Object3D;
}

interface LiveKeg {
  id: string;
  fortId: string;
  x: number;
  y: number;
  alive: boolean;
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
  onBank: ((amount: number, profile: CaptainProfile, stats: BankStats) => void) | null = null;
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
  usingTouch = false;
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
  private world: ArchipelagoWorld = buildArchipelago();
  private worldReady = false;
  private isles = new Map<string, LiveIsle>();
  private forts = new Map<string, LiveFort>();
  private loot = new Map<string, LiveLoot>();
  private npcs = new Map<string, LiveNpc>();
  private kegs = new Map<string, LiveKeg>();
  private shots: Shot[] = [];
  private remote = new Map<string, THREE.Object3D>();
  private telegraphs: THREE.Mesh[] = [];
  private mortarMarks: THREE.Mesh[] = [];
  private bursts: Burst[] = [];
  private particles: { mesh: THREE.Object3D; vx: number; vy: number; vz: number; until: number }[] = [];
  private whirlpool: THREE.Group | null = null;
  private hitStopUntil = 0;
  private galeCharge = 0;
  private galeSurgeUntil = 0;
  private chainIndex = 0;
  private chainMult = 1;
  private pendingChain = false;
  private floaters: Floater[] = [];
  private lastHud = 0;
  private ready = false;
  private shakeUntil = 0;
  private shakeAmp = 0;
  private streak = 0;
  private streakUntil = 0;
  private biomeName = "Sunlit Shallows";
  private regionToast = "";
  private regionUntil = 0;
  private conquerBanner = "";
  private conquerUntil = 0;
  private fortsConquered = 0;
  private playerFlashUntil = 0;
  private lastTelegraphDuration = 0;
  private lastVolleyGap = 0;
  private lastReloadMs = 0;
  private perks: RunPerks = emptyPerks();
  private perkDraft: PerkDef[] = [];
  private contract: ContractProgress | null = null;
  private offered = harborContracts();
  private waypoint: { x: number; y: number; name: string } | null = null;
  private mapCenter = { x: 0, y: 0 };
  private voyageStarted = 0;
  private nightSpawned = false;
  private ghostPath: { x: number; y: number }[] = [];
  private ghostTrail: { x: number; y: number }[] = [];
  private ghostMeshes: THREE.Mesh[] = [];
  private ghostDrawn = false;
  private voyageMemory: VoyageMemory = emptyVoyageMemory();
  private lastPathSample = 0;
  showGhosts = false;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private mortarAt = 0;
  private shotsFired = 0;
  private dashCount = 0;
  private briefingUntil = 0;
  private eventAt = 0;
  private eventBoostUntil = 0;
  private birds: { mesh: THREE.Object3D; cx: number; cy: number; radius: number; phase: number }[] = [];
  private mines = new Map<string, THREE.Object3D>();
  private currents: THREE.Mesh[] = [];
  private windMeshes: THREE.Group[] = [];
  private embers: THREE.Mesh[] = [];
  private scenery: THREE.Object3D[] = [];
  private bossEngaged = false;
  private pvp = false;
  private localEmote = "";
  private localEmoteUntil = 0;
  private remoteSpeech = new Map<string, { text: string; until: number }>();
  private remoteWakes: THREE.Mesh[] = [];
  private convoyAt = 0;
  private convoyLane = 0;
  private galeBursting = false;
  private kraken: {
    x: number;
    y: number;
    until: number;
    telegraphUntil: number;
    hp: number;
    alive: boolean;
    ring: THREE.Mesh;
    tentacles: THREE.Group[];
  } | null = null;
  private windToastUntil = 0;

  constructor(canvas: HTMLCanvasElement, profile: CaptainProfile) {
    this.canvas = canvas;
    this.profile = profile;
    this.run = createRun(profile.upgrades, profile.shipClass ?? "sloop");
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x1494b4, 1);
    this.camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 0.1, 900);
    this.hemi = new THREE.HemisphereLight(0xfff8e7, 0x1494b4, 1.72);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff4d2, 2.25);
    this.sun.position.set(46, 96, 28);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -90;
    this.sun.shadow.camera.right = 90;
    this.sun.shadow.camera.top = 90;
    this.sun.shadow.camera.bottom = -90;
    this.scene.add(this.sun);
    this.oceanMat = makeOceanMaterial();
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 96, 96), this.oceanMat);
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
    dressShipClass(this.playerMesh, this.profile.shipClass ?? "sloop");
    this.scene.add(this.playerMesh);
    this.titleShip = this.models.clone("ship");
    brightenSails(this.titleShip);
    dressShipClass(this.titleShip, this.profile.shipClass ?? "sloop");
    this.titleShip.position.set(22, 0, 14);
    this.titleShip.rotation.y = Math.PI * 0.62;
    this.scene.add(this.titleShip);
    const spawn = spawnPoint(this.seed);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.spawnWorld();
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
    this.run.maxHull = createRun(profile.upgrades, profile.shipClass ?? "sloop").maxHull;
    this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    this.refreshShipLook();
  }

  play(): void {
    this.resetVoyage();
    this.docked = true;
    this.paused = false;
    this.screen = "board";
    if (this.titleShip) this.titleShip.visible = false;
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  chooseContract(id: string): void {
    const picked = this.offered.find((item) => item.id === id) ?? this.offered[0];
    if (!picked) return;
    this.contract = startContract(picked);
    this.waypoint = { x: picked.x, y: picked.y, name: picked.targetName };
    this.docked = false;
    this.screen = "sail";
    this.shieldUntil = grantSpawnShield(performance.now());
    this.voyageStarted = Date.now();
    this.run.startedAt = this.voyageStarted;
    this.briefingUntil = performance.now() + 3000;
    this.eventAt = performance.now() + 38000;
    this.convoyAt = performance.now() + 28000;
    this.bossEngaged = false;
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  sailOut(): void {
    this.docked = false;
    this.paused = false;
    this.screen = this.contract ? "sail" : "board";
    this.shieldUntil = grantSpawnShield(performance.now());
    this.onScreen?.(this.screen);
  }

  dock(): boolean {
    if (this.screen !== "sail") return false;
    if (this.nearBuoy()) {
      this.docked = true;
      this.player.vx = 0;
      this.player.vy = 0;
      this.screen = "harbor";
      this.onScreen?.(this.screen);
      this.publishHud(true);
      return true;
    }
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
    this.ghostTrail = this.ghostPath.slice();
    this.ghostDrawn = false;
    try {
      localStorage.setItem("galewake.ghostTrail", JSON.stringify(this.ghostTrail));
    } catch {
      /* private mode still keeps the in-memory trail */
    }
    this.onBank?.(result.bankedNow, this.profile, this.bankStats(result.bankedNow));
    this.publishHud(true);
    return result.bankedNow;
  }

  toggleMap(): void {
    if (this.screen === "map") {
      this.screen = this.docked ? "harbor" : "sail";
    } else if (this.screen === "sail" || this.screen === "harbor" || this.screen === "board") {
      this.mapCenter = { x: this.player.x, y: this.player.y };
      this.screen = "map";
    }
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  setWaypoint(x: number, y: number, name: string): void {
    this.waypoint = { x, y, name };
    this.onToast?.(`Waypoint set · ${name}`);
    this.publishHud(true);
  }

  recenterMap(): void {
    this.mapCenter = { x: this.player.x, y: this.player.y };
    this.publishHud(true);
  }

  togglePause(): void {
    if (this.screen === "paused") {
      this.resume();
      return;
    }
    if (this.screen !== "sail") return;
    this.paused = true;
    this.screen = "paused";
    this.onScreen?.(this.screen);
  }

  resume(): void {
    this.paused = false;
    this.screen = "sail";
    this.onScreen?.(this.screen);
  }

  returnToHarbor(): void {
    this.paused = false;
    this.player.x = 20;
    this.player.y = 18;
    this.docked = true;
    this.screen = "harbor";
    this.onScreen?.(this.screen);
  }

  pickPerk(id: PerkId): void {
    this.perks = applyPerk(this.perks, id);
    if (id === "emergency_patch") {
      this.run.maxHull += 1;
      this.run.hull = Math.min(this.run.maxHull, this.run.hull + 2);
    }
    this.perkDraft = [];
    this.paused = false;
    if (this.pendingChain && this.contract?.complete) {
      this.screen = "chain";
      this.paused = true;
    } else {
      this.screen = "sail";
    }
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  galeBurst(): void {
    this.tryGale(performance.now());
  }

  pushDeeper(): void {
    if (this.screen !== "chain" || !this.contract) return;
    this.chainIndex += 1;
    this.chainMult = chainMultiplier(this.chainIndex);
    const next = nextChainContract(this.contract.contract.id.replace(/:chain:\d+$/, ""), this.chainIndex - 1);
    this.contract = startContract(next);
    this.waypoint = { x: next.x, y: next.y, name: next.targetName };
    this.pendingChain = false;
    this.paused = false;
    this.screen = "sail";
    this.briefingUntil = performance.now() + 2800;
    this.onToast?.(`Push Deeper · ${this.chainMult.toFixed(1)}× gold`);
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  sailToBank(): void {
    if (this.screen !== "chain") return;
    const buoy = this.world.landmarks
      .filter((mark) => mark.kind === "buoy")
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    const harborDist = Math.hypot(this.player.x, this.player.y);
    const buoyDist = buoy ? Math.hypot(buoy.x - this.player.x, buoy.y - this.player.y) : Infinity;
    this.waypoint = buoy && buoyDist < harborDist ? { x: buoy.x, y: buoy.y, name: buoy.name } : bankBeacon();
    this.pendingChain = false;
    this.paused = false;
    this.screen = "sail";
    this.onToast?.(`Sail to Bank · ${this.waypoint.name}`);
    this.onScreen?.(this.screen);
    this.publishHud(true);
  }

  unlockShipClass(id: ShipClassId): boolean {
    const unlocked = this.profile.unlockedShips ?? ["sloop"];
    const result = unlockShip(id, this.profile.bankedGold, unlocked);
    if (!result) return false;
    this.profile = { ...this.profile, bankedGold: result.bankedGold, unlockedShips: result.unlocked, shipClass: id };
    this.run.maxHull = createRun(this.profile.upgrades, id).maxHull;
    this.run.hull = Math.min(this.run.maxHull, this.run.hull + shipClassById(id).hearts);
    this.refreshShipLook();
    this.onBank?.(0, this.profile, this.bankStats(0));
    this.publishHud(true);
    return true;
  }

  selectShipClass(id: ShipClassId): boolean {
    const unlocked = this.profile.unlockedShips ?? ["sloop"];
    if (!unlocked.includes(id)) return false;
    this.profile = { ...this.profile, shipClass: id };
    this.run.maxHull = createRun(this.profile.upgrades, id).maxHull;
    this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    this.refreshShipLook();
    this.onBank?.(0, this.profile, this.bankStats(0));
    this.publishHud(true);
    return true;
  }

  grantBanked(amount: number): void {
    this.profile = { ...this.profile, bankedGold: this.profile.bankedGold + Math.max(0, amount) };
    this.publishHud(true);
  }

  fillGale(): void {
    this.galeCharge = 100;
    this.publishHud(true);
  }

  forceCombo(streak: number): void {
    this.streak = Math.max(0, streak);
    this.streakUntil = performance.now() + 10_000;
    this.publishHud(true);
  }

  completeActiveContract(): void {
    if (!this.contract || this.contract.complete) return;
    this.completeContract({ ...this.contract, progress: this.contract.contract.needed, complete: true });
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

  setPointerMode(touch: boolean): void {
    this.usingTouch = touch;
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

  emote(text: string): void {
    if (this.screen !== "sail" && this.screen !== "paused") return;
    const picked = emoteByText(text);
    const label = picked?.text ?? text.slice(0, 24);
    this.localEmote = label;
    this.localEmoteUntil = performance.now() + 2800;
    seaLink.sendEmote(label);
    this.publishHud(true);
  }

  setPvp(on: boolean): void {
    this.pvp = on;
    this.onToast?.(on ? "Open PvP — rival captains can duel" : "Friendly seas — co-op sailing");
    this.publishHud(true);
  }

  grantPerk(id: PerkId): void {
    this.perks = applyPerk(this.perks, id);
    this.publishHud(true);
  }

  spawnConvoy(): void {
    this.launchConvoy(performance.now());
  }

  spawnKraken(): void {
    this.launchKraken(this.player.x + 18, this.player.y - 12, performance.now());
  }

  spawnRepairCrate(x = this.player.x + 8, y = this.player.y + 6): void {
    this.spawnLoot({ id: `loot:repair:debug:${Math.round(performance.now())}`, x, y, gold: 0, kind: "repair" });
  }

  openRanks(): void {
    this.screen = "ranks";
    this.onScreen?.(this.screen);
  }

  getHud(): HudState {
    return this.buildHud();
  }

  debug() {
    const vessels = [
      { role: "player", label: this.profile.handle },
      ...[...this.npcs.values()].filter((npc) => npc.alive).map((npc) => ({ role: "raider", label: npc.name })),
      ...seaLink.sailors.filter((s) => !s.id.endsWith(`:${seaLink.session}`)).map((s) => ({ role: "player-remote", label: s.handle })),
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
      dockReady: inHarborRing(this.player) || this.nearBuoy(),
      nearHarbor: Math.hypot(this.player.x, this.player.y) <= HARBOR_NEAR_RADIUS,
      dashReady: dashReady(performance.now(), this.dashReadyAt),
      shots: this.shots.length,
      shotsFired: this.shotsFired,
      dashCount: this.dashCount,
      stickActive: this.stick.active,
      enemyShots: this.shots.filter((shot) => shot.enemy).length,
      telegraphing:
        [...this.npcs.values()].some((npc) => isTelegraphing(npc.cycle, performance.now())) ||
        [...this.forts.values()].some((fort) => isTelegraphing(fort.cycle, performance.now())),
      pickupRange: pickupRadius(this.profile.upgrades.astrolabe) + pickupBonus(this.perks),
      biome: biomeAt(this.player.x, this.player.y).id,
      biomeName: biomeNameAt(this.player.x, this.player.y),
      region: regionAt(this.player.x, this.player.y).id,
      fortsConquered: this.fortsConquered,
      conqueredVisible: [...this.forts.values()].some((fort) => fort.captured && fort.mesh.visible),
      vessels,
      emptyBoats: 0,
      nearby: {
        forts: this.forts.size,
        loot: [...this.loot.values()].filter((item) => !item.taken).length,
        npcs: [...this.npcs.values()].filter((npc) => npc.alive).length,
        landmarks: this.world.landmarks.length + this.scenery.length,
        birds: this.birds.length,
        mines: this.mines.size,
      },
      canvas: {
        width: this.canvas.width,
        height: this.canvas.height,
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        pixelRatio: this.renderer.getPixelRatio(),
      },
      kegs: [...this.kegs.values()].map((keg) => ({ id: keg.id, fortId: keg.fortId, x: keg.x, y: keg.y, alive: keg.alive })),
      live: seaLink.live,
      remotes: [...this.remote.keys()],
      remoteSailors: seaLink.sailors
        .filter((s) => !s.id.endsWith(`:${seaLink.session}`))
        .map((s) => ({ id: s.id, handle: displayHandle(s.handle), x: s.x, y: s.y, emote: s.emote })),
      speed: Math.hypot(this.player.vx, this.player.vy),
      inWindStream: Boolean(windStreamAt(this.player.x, this.player.y, this.world.windStreams)),
      windBoost: windBoostAt(this.player.x, this.player.y, this.world.windStreams),
      pvp: this.pvp,
      localEmote: performance.now() < this.localEmoteUntil ? this.localEmote : "",
      bossEngaged: this.bossEngaged,
      beaconVisible: Boolean(this.contractBeacon()),
      bossBarVisible: Boolean(this.bossHud()),
      kraken: this.kraken ? { x: this.kraken.x, y: this.kraken.y, alive: this.kraken.alive, hp: this.kraken.hp } : null,
      convoy: [...this.npcs.values()]
        .filter((npc) => npc.alive && npc.id.startsWith("npc:convoy"))
        .map((npc) => ({ id: npc.id, x: npc.x, y: npc.y, name: npc.name })),
      lastTelegraphDuration: this.lastTelegraphDuration,
      lastVolleyGap: this.lastVolleyGap,
      lastReloadMs: this.lastReloadMs,
      streak: this.streak,
      streakMult: comboMultiplier(this.streak),
      comboLabel: comboLabel(this.streak),
      galeCharge: this.galeCharge,
      galeReady: galeReady(this.galeCharge),
      shipClass: this.profile.shipClass ?? "sloop",
      chainIndex: this.chainIndex,
      chainMult: this.chainMult,
      unlockedShips: this.profile.unlockedShips ?? ["sloop"],
      maxHull: this.run.maxHull,
      loot: [...this.loot.values()].filter((item) => !item.taken).map((item) => ({ id: item.id, x: item.x, y: item.y, gold: item.gold, kind: item.kind })),
      forts: [...this.forts.values()].map((fort) => ({
        id: fort.id,
        name: fort.name,
        x: fort.x,
        y: fort.y,
        hp: fort.hp,
        maxHp: fort.maxHp,
        captured: fort.captured,
        breached: fort.breached,
        visible: fort.mesh.visible,
        vaultGold: fort.vaultGold,
      })),
      npcs: [...this.npcs.values()]
        .filter((npc) => npc.alive)
        .map((npc) => ({
          id: npc.id,
          name: npc.name,
          x: npc.x,
          y: npc.y,
          hp: npc.hp,
          maxHp: npc.maxHp,
          kind: npc.kind,
          role: npc.role,
        })),
      relics: [...this.loot.values()]
        .filter((item) => item.kind === "relic")
        .map((item) => ({ id: item.id, x: item.x, y: item.y, taken: item.taken })),
      cannonDamage: cannonStats(this.profile.upgrades.vane).damage,
      perks: this.perks.owned,
      perkDraft: this.perkDraft.map((perk) => perk.id),
      contract: this.contract,
      waypoint: this.waypoint,
      mapCenter: this.mapCenter,
      timeOfDay: timeOfDay(this.elapsed()).phase,
      goldMult: timeOfDay(this.elapsed()).multiplier,
      usingTouch: this.usingTouch,
      paused: this.paused,
      voyageMemory: this.voyageMemory,
      enemyShotColors: { halo: "#FF3B30", core: "#FFE066" },
      floaters: this.floaters.map((item) => item.text),
    };
  }

  teleport(x: number, y: number): void {
    const next = clampToWorld({ x, y });
    this.player.x = next.x;
    this.player.y = next.y;
    this.noteBiome();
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

  nearestFortPos(): { id: string; x: number; y: number; hp: number; captured: boolean } | null {
    const fort = [...this.forts.values()].sort(
      (a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y),
    )[0];
    return fort ? { id: fort.id, x: fort.x, y: fort.y, hp: fort.hp, captured: fort.captured } : null;
  }

  nearestRaiderPos(): { id: string; x: number; y: number; hp: number } | null {
    const npc = [...this.npcs.values()]
      .filter((item) => item.alive && item.kind === "raider")
      .filter((item) => !item.id.startsWith("npc:convoy") || Math.hypot(item.x - this.player.x, item.y - this.player.y) < 110)
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    return npc ? { id: npc.id, x: npc.x, y: npc.y, hp: npc.hp } : null;
  }

  clearShield(): void {
    this.shieldUntil = 0;
  }

  sampleRegions(): { id: RegionId; name: string; x: number; y: number; shallow: string }[] {
    return [
      { id: "sunlit_shallows", name: "Sunlit Shallows", x: 40, y: 40, shallow: regionPalette("sunlit_shallows").shallow },
      { id: "ember_caldera", name: "Ember Caldera", x: 640, y: -640, shallow: regionPalette("ember_caldera").shallow },
      { id: "wreckers_graveyard", name: "Wreckers' Graveyard", x: -640, y: -640, shallow: regionPalette("wreckers_graveyard").shallow },
      { id: "storm_belt", name: "Storm Belt", x: -640, y: 640, shallow: regionPalette("storm_belt").shallow },
      { id: "dreadspire_atoll", name: "Dreadspire Atoll", x: 640, y: 640, shallow: regionPalette("dreadspire_atoll").shallow },
    ];
  }

  private elapsed(): number {
    return this.voyageStarted ? Date.now() - this.voyageStarted : 0;
  }

  private bankStats(amount: number) {
    return {
      banked_gold: amount,
      islands_charted: this.run.contractsCompleted,
      pvp_salvaged: this.run.rivalsSunk,
      contracts_completed: this.run.contractsCompleted,
      forts_conquered: this.run.fortsRaided,
      relics_collected: this.run.relicsCollected,
      night_multiplier: timeOfDay(this.elapsed()).multiplier,
    };
  }

  private resetVoyage(): void {
    this.run = createRun(this.profile.upgrades, this.profile.shipClass ?? "sloop");
    this.perks = emptyPerks();
    this.perkDraft = [];
    this.contract = null;
    this.offered = harborContracts();
    this.waypoint = null;
    this.fortsConquered = 0;
    this.streak = 0;
    this.galeCharge = 0;
    this.chainIndex = 0;
    this.chainMult = 1;
    this.pendingChain = false;
    this.nightSpawned = false;
    this.voyageStarted = 0;
    this.ghostPath = [];
    this.voyageMemory = emptyVoyageMemory();
    this.bossEngaged = false;
    this.localEmote = "";
    this.clearKraken();
    const spawn = spawnPoint(this.seed);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.iframeUntil = 0;
    this.biomeName = biomeNameAt(this.player.x, this.player.y);
    this.rebuildWorld();
  }

  private spawnWorld(): void {
    if (this.worldReady) return;
    this.world = buildArchipelago(this.seed);
    for (const isle of this.world.islands) this.spawnIsle(isle);
    for (const fort of this.world.forts) this.spawnFort(fort);
    for (const drop of this.world.loot) this.spawnLoot({ ...drop, kind: drop.kind });
    for (const relic of this.world.relics) {
      this.spawnLoot({ id: relic.id, x: relic.x, y: relic.y, gold: relic.gold, kind: "relic" }, relic.region);
    }
    for (const npc of this.world.npcs) this.spawnNpc(npc);
    for (const fort of this.world.forts) {
      fort.kegs.forEach((keg, index) => this.spawnKeg(`${fort.id}:keg:${index}`, fort.id, keg.x, keg.y));
    }
    const volcano = makeVolcano();
    volcano.position.set(640, 0, -640);
    this.scene.add(volcano);
    this.scenery.push(volcano);
    const wreck = makeWreckRibs();
    wreck.position.set(-640, 0, -640);
    wreck.scale.set(1.35, 1.35, 1.35);
    this.scene.add(wreck);
    this.scenery.push(wreck);
    const whirl = makeWhirlpool();
    whirl.position.set(WHIRLPOOL_X, 0, WHIRLPOOL_Y);
    this.scene.add(whirl);
    this.whirlpool = whirl;
    this.scenery.push(whirl);
    const mist = makeMistRing();
    mist.position.set(-640, 0.3, -640);
    this.scene.add(mist);
    this.scenery.push(mist);
    const beam = makeLighthouseBeam();
    this.harborMesh.add(beam);
    this.scenery.push(this.harborMesh);
    const dock = makeDock();
    dock.position.set(28, 0, 22);
    this.scene.add(dock);
    this.scenery.push(dock);
    for (const palm of [makePalmCluster(-22, 18), makePalmCluster(18, -16), makePalmCluster(-48, -8)]) {
      this.scene.add(palm);
      this.scenery.push(palm);
    }
    for (const mark of this.world.landmarks.filter((item) => item.kind === "buoy")) {
      const buoy = makeBuoy();
      buoy.position.set(mark.x, 0, mark.y);
      this.scene.add(buoy);
      this.scenery.push(buoy);
    }
    for (const current of this.world.currents) {
      const ribbon = makeCurrentRibbon(current.length);
      ribbon.position.set(current.x, 0.18, current.y);
      ribbon.rotation.z = current.angle;
      this.scene.add(ribbon);
      this.currents.push(ribbon);
      this.scenery.push(ribbon);
    }
    for (const stream of this.world.windStreams) {
      const mid = streamMidpoint(stream);
      const mesh = makeWindStream(streamLength(stream), stream.width);
      mesh.position.set(mid.x, 0, mid.y);
      mesh.rotation.y = -streamAngle(stream) + Math.PI / 2;
      this.scene.add(mesh);
      this.windMeshes.push(mesh);
      this.scenery.push(mesh);
    }
    for (const mark of this.world.landmarks.filter((item) => item.kind !== "buoy")) {
      this.spawnLoot({ id: `loot:repair:${mark.id}`, x: mark.x + 26, y: mark.y + 18, gold: 0, kind: "repair" });
    }
    for (const mine of this.world.mines) {
      const mesh = makeMine();
      mesh.position.set(mine.x, 0, mine.y);
      this.scene.add(mesh);
      this.mines.set(mine.id, mesh);
      this.scenery.push(mesh);
    }
    for (const stack of [
      [700, -700],
      [560, -700],
      [-760, 620],
      [760, 700],
    ] as const) {
      const mesh = makeSeaStack();
      mesh.position.set(stack[0], 8, stack[1]);
      this.scene.add(mesh);
      this.scenery.push(mesh);
    }
    const arch = makeCitadelArch();
    arch.position.set(640, 0, 640);
    this.scene.add(arch);
    this.scenery.push(arch);
    for (const pos of [
      [668, 608],
      [732, 648],
      [690, 668],
    ] as const) {
      const brazier = makeBrazier();
      brazier.position.set(pos[0], 0, pos[1]);
      this.scene.add(brazier);
      this.scenery.push(brazier);
    }
    const banner = makeSkullBanner();
    banner.position.set(652, 0, 592);
    this.scene.add(banner);
    this.scenery.push(banner);
    for (let i = 0; i < 10; i += 1) {
      const ember = makeEmber();
      ember.position.set(640 + (i % 5) * 2 - 4, 34 + i, -640);
      this.scene.add(ember);
      this.embers.push(ember);
    }
    const birdHomes = [
      { x: 0, y: 0 },
      { x: 640, y: -640 },
      { x: -640, y: -640 },
      { x: -640, y: 640 },
      { x: 640, y: 640 },
    ];
    birdHomes.forEach((home, index) => {
      for (let i = 0; i < 3; i += 1) {
        const mesh = makeBird();
        this.scene.add(mesh);
        this.birds.push({ mesh, cx: home.x, cy: home.y, radius: 28 + i * 6, phase: index + i * 0.7 });
      }
    });
    this.worldReady = true;
  }

  private rebuildWorld(): void {
    for (const fort of this.forts.values()) {
      fort.captured = false;
      fort.hp = fort.maxHp;
      fort.mesh.visible = true;
      this.restoreFortLook(fort);
    }
    for (const npc of this.npcs.values()) {
      npc.alive = true;
      npc.hp = npc.maxHp;
      npc.x = npc.homeX;
      npc.y = npc.homeY;
      npc.mesh.visible = true;
      npc.mesh.position.set(npc.x, 0, npc.y);
      npc.mesh.rotation.z = 0;
      npc.sinkUntil = 0;
      npc.cycle = idleCycle();
    }
    for (const item of this.loot.values()) {
      item.taken = false;
      item.mesh.visible = true;
    }
    for (const keg of this.kegs.values()) {
      keg.alive = true;
      keg.mesh.visible = true;
    }
    for (const fort of this.forts.values()) {
      fort.breached = false;
      fort.captureMs = 0;
      if (fort.captureRing) fort.captureRing.visible = false;
    }
    for (const item of this.loot.values()) {
      item.salvageMs = 0;
      if (item.ring) item.ring.visible = true;
      item.salvageFrom = 0;
    }
    for (const npc of [...this.npcs.values()]) {
      if (npc.id.startsWith("npc:prowler") || npc.id.startsWith("npc:convoy") || npc.id.startsWith("npc:ambush")) {
        this.scene.remove(npc.mesh);
        this.npcs.delete(npc.id);
      }
    }
  }

  private bind(): void {
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("orientationchange", () => this.resize());
    window.visualViewport?.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (event) => {
      this.keys.add(event.key.toLowerCase());
      if (event.key === " " || event.key.toLowerCase() === "e" || event.key.toLowerCase() === "m" || event.key.toLowerCase() === "q") {
        event.preventDefault();
      }
      if (event.key === "Escape") this.togglePause();
      if (event.key.toLowerCase() === "m") this.toggleMap();
      if (event.key.toLowerCase() === "e") this.dock();
      if (event.key === "Shift") this.tryDash(performance.now());
      if (event.key === " ") this.tryFire(performance.now());
      if (event.key.toLowerCase() === "q") this.tryGale(performance.now());
      const emote = emoteByKey(event.key);
      if (emote) this.emote(emote.text);
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
    this.canvas.addEventListener("pointermove", (event) => {
      this.usingTouch = event.pointerType === "touch";
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.mouseWorld = this.screenToWorld(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      this.usingTouch = event.pointerType === "touch";
      if (event.pointerType !== "touch") {
        this.pointer.down = true;
        this.mouseWorld = this.screenToWorld(event.clientX, event.clientY);
        if (event.button === 2) this.tryGale(performance.now());
        else this.tryFire(performance.now());
      }
    });
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("pointerup", () => {
      this.pointer.down = false;
    });
  }

  private viewSize(): { w: number; h: number } {
    const vv = window.visualViewport;
    return {
      w: Math.max(1, Math.round(vv?.width ?? window.innerWidth)),
      h: Math.max(1, Math.round(vv?.height ?? window.innerHeight)),
    };
  }

  private resize(): void {
    const { w, h } = this.viewSize();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.applyView(Math.min(w, h) < 500 ? 142 : 158);
  }

  private applyView(view: number): void {
    const { w, h } = this.viewSize();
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
    const nowLoop = performance.now();
    if (this.ready && this.screen === "sail" && !this.paused && nowLoop >= this.hitStopUntil) this.tick(dt);
    if (this.ready) this.syncMultiplayer();
    this.draw();
    this.publishHud(false);
  };

  private tick(dt: number): void {
    const now = performance.now();
    this.steer(dt);
    this.moveNpcs(dt, now);
    this.moveShots(dt, now);
    this.collectLoot(dt);
    this.tickMortars(now);
    this.tickMines();
    this.tickCapture(dt);
    this.tickWorldEvent(now);
    this.tickConvoy(now);
    this.tickKraken(now);
    this.tickWindFx(now);
    this.tickWhirlpool(dt);
    this.tickSinking(now);
    this.noteBiome();
    this.noteNight();
    this.samplePath();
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
    const ship = shipClassById(this.profile.shipClass);
    if (desired !== null) this.player.heading = steerToward(this.player.heading, desired, ship.turnRate, dt);
    if (!this.usingTouch) this.aim = desktopAim(this.player, this.mouseWorld);
    else this.aim = mobileAim(this.player, this.player.heading, this.threats());
    const now = performance.now();
    const dashing = now < this.dashUntil;
    let speed =
      sailStats(this.profile.upgrades.wing).knots * KNOT_TO_SPEED * sailMultiplier(this.perks) * (dashing ? DASH_MULT : 1);
    speed *= this.currentBoost();
    speed *= windBoostAt(this.player.x, this.player.y, this.world.windStreams);
    if (now < this.eventBoostUntil) speed *= 2;
    if (now < this.galeSurgeUntil) speed *= 1.45;
    const moving = desired !== null || dashing;
    const targetVx = moving ? Math.cos(this.player.heading) * speed : 0;
    const targetVy = moving ? Math.sin(this.player.heading) * speed : 0;
    const blend = 1 - Math.exp(-SAIL_ACCEL * dt);
    this.player.vx += (targetVx - this.player.vx) * blend;
    this.player.vy += (targetVy - this.player.vy) * blend;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    const clamped = clampToWorld(this.player);
    this.player.x = clamped.x;
    this.player.y = clamped.y;
    const obstacles: Obstacle[] = [
      ...[...this.isles.values()].map((isle) => ({ id: isle.id, x: isle.x, y: isle.y, radius: isle.radius })),
      ...[...this.forts.values()].map((fort) => ({ id: fort.id, x: fort.x, y: fort.y, radius: fort.radius * 0.72 })),
      { id: "harbor", x: 0, y: 0, radius: 30 },
      { id: "volcano", x: 640, y: -640, radius: 26 },
    ];
    const nearSafeFort = [...this.forts.values()].some(
      (fort) => fort.captured && Math.hypot(this.player.x - fort.x, this.player.y - fort.y) < fort.radius + 28,
    );
    const invuln = spawnShieldActive(now, this.shieldUntil) || now < this.dashUntil || nearSafeFort;
    const hit = resolveObstacleHit(this.player, obstacles, now, this.iframeUntil, invuln);
    this.player.x = hit.body.x;
    this.player.y = hit.body.y;
    this.player.vx = hit.body.vx || this.player.vx;
    this.player.vy = hit.body.vy || this.player.vy;
    this.iframeUntil = hit.iframeUntil;
    if (hit.damaged) this.hurt("Reef Rocks");
    if (dashing && hasPerk(this.perks, "ramming_prow")) this.ramNearby();
    if (this.pointer.down && !this.usingTouch) this.tryFire(now);
  }

  private currentBoost(): number {
    for (const current of this.world.currents) {
      if (Math.hypot(this.player.x - current.x, this.player.y - current.y) < current.length * 0.55) return current.boost;
    }
    return 1;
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
    this.shotsFired += 1;
    const damage = cannonStats(this.profile.upgrades.vane).damage;
    const ship = shipClassById(this.profile.shipClass);
    const count = classVolleyCount(ship.id, hasPerk(this.perks, "twin_broadside"));
    for (const shot of symmetricVolley(this.player, this.aim, SHOT_SPEED, count, ship.volleySpread)) {
      const mesh = makePlayerShot();
      mesh.position.set(shot.x, 1.4, shot.y);
      this.scene.add(mesh);
      this.shots.push({ ...shot, enemy: false, damage, life: SHOT_LIFE, mesh });
    }
    this.spawnMuzzle();
    audio.play("cannon");
    seaLink.sendBroadside({ x: this.player.x, y: this.player.y, aim: this.aim });
    this.punch(90, 0.55);
  }

  private tryGale(now: number): void {
    if (this.screen !== "sail" || !galeReady(this.galeCharge)) return;
    this.galeCharge = spendGale(this.galeCharge);
    this.galeBursting = true;
    this.galeSurgeUntil = now + GALE_SURGE_MS;
    const ring = makeGaleRing();
    ring.position.set(this.player.x, 0.32, this.player.y);
    this.scene.add(ring);
    this.bursts.push({ mesh: ring, until: now + 520 });
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      const dist = Math.hypot(npc.x - this.player.x, npc.y - this.player.y);
      if (dist > GALE_RADIUS) continue;
      const push = (GALE_RADIUS - dist) * 0.28;
      const ang = Math.atan2(npc.y - this.player.y, npc.x - this.player.x);
      npc.x += Math.cos(ang) * push;
      npc.y += Math.sin(ang) * push;
      this.damageNpc(npc, GALE_DAMAGE, now);
    }
    this.shots = this.shots.filter((shot) => {
      if (!shot.enemy) return true;
      if (Math.hypot(shot.x - this.player.x, shot.y - this.player.y) > GALE_RADIUS) return true;
      this.scene.remove(shot.mesh);
      if (shot.trail) this.scene.remove(shot.trail);
      return false;
    });
    this.blastKraken(now);
    this.galeBursting = false;
    this.hitStop(HIT_STOP_MS + 4);
    this.punch(180, 1.15);
    this.burstBits(this.player.x, this.player.y, 10, "gold");
    audio.play("cannon");
    this.onToast?.("Gale Burst!");
  }

  private tryDash(now: number): void {
    if (this.screen !== "sail" || !dashReady(now, this.dashReadyAt)) return;
    this.dashUntil = now + DASH_DURATION_MS;
    this.dashCount += 1;
    this.dashReadyAt = now + dashCooldownMs(shipClassById(this.profile.shipClass).dashCooldownMs, this.perks);
    this.iframeUntil = Math.max(this.iframeUntil, now + DASH_IFRAMES_MS);
    const speed = sailStats(this.profile.upgrades.wing).knots * KNOT_TO_SPEED * DASH_MULT * sailMultiplier(this.perks);
    this.player.vx = Math.cos(this.player.heading) * speed;
    this.player.vy = Math.sin(this.player.heading) * speed;
    if (hasPerk(this.perks, "powder_kegs")) {
      const id = `drop:${now}`;
      this.spawnLoot({
        id,
        x: this.player.x - Math.cos(this.player.heading) * 12,
        y: this.player.y - Math.sin(this.player.heading) * 12,
        gold: 0,
        kind: "barrel",
      });
    }
    audio.play("dash");
    this.punch(110, 0.4);
    for (let i = 0; i < 5; i += 1) this.spawnWake(true);
  }

  private ramNearby(): void {
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      if (Math.hypot(npc.x - this.player.x, npc.y - this.player.y) < 12) {
        this.damageNpc(npc, 28, performance.now());
        npc.x += Math.cos(this.player.heading) * 10;
        npc.y += Math.sin(this.player.heading) * 10;
      }
    }
  }

  private moveNpcs(dt: number, now: number): void {
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      const dist = Math.hypot(this.player.x - npc.x, this.player.y - npc.y);
      const fromHome = Math.hypot(this.player.x - npc.homeX, this.player.y - npc.homeY);
      const leash = npc.role === "prowler" ? 280 : 190;
      const convoy = npc.id.startsWith("npc:convoy");
      const aggroRange = convoy ? 72 : npc.role === "skirmisher" ? 140 : npc.role === "patrol" ? 96 : 120;
      const aggro = npc.kind === "raider" && dist < aggroRange && (convoy || fromHome < leash);
      if (aggro) {
        npc.heading = Math.atan2(this.player.y - npc.y, this.player.x - npc.x);
        const range = npc.role === "galleon" || npc.role === "boss" ? RAIDER_FIRE_RANGE + 12 : RAIDER_FIRE_RANGE;
        this.tickEnemyFire(npc, npc.x, npc.y, dist < range, now, npc.role === "boss" ? 3 : 1, npc.id);
      } else if (convoy) {
        if (npc.cycle.phase === "telegraph") npc.cycle = idleCycle();
        if (Math.hypot(npc.x, npc.y) > 1120) {
          npc.alive = false;
          npc.mesh.visible = false;
        }
      } else {
        const homeDist = Math.hypot(npc.x - npc.homeX, npc.y - npc.homeY);
        if (homeDist > 36) npc.heading = Math.atan2(npc.homeY - npc.y, npc.homeX - npc.x);
        else npc.heading += dt * 0.25;
        if (npc.cycle.phase === "telegraph") npc.cycle = idleCycle();
      }
      let speed = npc.role === "skirmisher" ? 15 : npc.role === "galleon" || npc.role === "boss" ? 8 : 11;
      if (now < npc.slowUntil) speed *= chainSlow(this.perks);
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
      this.tickEnemyFire(fort, fort.x, fort.y, dist < FORT_FIRE_RANGE, now, 1, fort.id);
      flashWhite(fort.mesh, now < fort.flashUntil);
    }
  }

  private tickEnemyFire(
    actor: { cycle: FireCycle; lastFireAt: number },
    x: number,
    y: number,
    inRange: boolean,
    now: number,
    _damage: number,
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
      const fan = _damage >= 3 ? 3 : shots;
      for (let i = 0; i < fan; i += 1) {
        const spread = (i - (fan - 1) / 2) * 8;
        this.enemyShot(x, y, actor.cycle.aimX + spread, actor.cycle.aimY - spread);
      }
      const reload = reloadDuration(seedKey.length * 31 + Math.floor(now / 100));
      this.lastReloadMs = reload;
      actor.cycle = afterVolley(now, reload);
    }
  }

  private enemyShot(x: number, y: number, tx: number, ty: number): void {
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
      damage: 1,
      life: SHOT_LIFE,
      mesh,
      trail,
    });
    audio.play("cannon");
  }

  private tickMortars(now: number): void {
    if (regionAt(this.player.x, this.player.y).id !== "ember_caldera") return;
    if (now < this.mortarAt) return;
    const tower = this.world.mortars
      .slice()
      .sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    if (!tower || Math.hypot(tower.x - this.player.x, tower.y - this.player.y) > 240) return;
    this.mortarAt = now + 3600;
    const mark = makeMortarTarget();
    mark.position.set(this.player.x, 0.24, this.player.y);
    this.scene.add(mark);
    this.mortarMarks.push(mark);
    const mesh = makeEnemyShot();
    this.scene.add(mesh);
    this.shots.push({
      x: tower.x,
      y: tower.y,
      vx: 0,
      vy: 0,
      enemy: true,
      damage: 1,
      life: 1.15,
      mesh,
      mortar: true,
      tx: this.player.x,
      ty: this.player.y,
    });
  }

  private tickMines(): void {
    for (const mine of this.world.mines) {
      if (Math.hypot(this.player.x - mine.x, this.player.y - mine.y) < 10) {
        const now = performance.now();
        if (canTakeDamage(now, this.shieldUntil, this.iframeUntil) && now >= this.dashUntil) this.hurt("Sea Mine");
        mine.x = 9999;
        const mesh = this.mines.get(mine.id);
        if (mesh) mesh.visible = false;
      }
    }
  }

  private moveShots(dt: number, now: number): void {
    const remain: Shot[] = [];
    for (const shot of this.shots) {
      if (shot.mortar) {
        shot.life -= dt;
        const t = 1 - Math.max(0, shot.life) / 1.15;
        shot.x = shot.x + ((shot.tx ?? shot.x) - shot.x) * 0.08;
        shot.y = shot.y + ((shot.ty ?? shot.y) - shot.y) * 0.08;
        shot.mesh.position.set(shot.x, 8 * Math.sin(t * Math.PI) + 1.4, shot.y);
        if (shot.life <= 0) {
          this.scene.remove(shot.mesh);
          const mark = this.mortarMarks.pop();
          if (mark) this.scene.remove(mark);
          if (
            Math.hypot((shot.tx ?? 0) - this.player.x, (shot.ty ?? 0) - this.player.y) < 12 &&
            canTakeDamage(now, this.shieldUntil, this.iframeUntil) &&
            now >= this.dashUntil
          ) {
            this.hurt("Mortar");
          }
          this.splash(shot.tx ?? shot.x, shot.ty ?? shot.y);
          continue;
        }
        remain.push(shot);
        continue;
      }
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      shot.mesh.position.set(shot.x, 1.4, shot.y);
      if (shot.trail) shot.trail.position.set(shot.x - shot.vx * 0.04, 1.15, shot.y - shot.vy * 0.04);
      let hit = false;
      if (!shot.enemy) {
        for (const keg of this.kegs.values()) {
          if (!keg.alive) continue;
          if (Math.hypot(shot.x - keg.x, shot.y - keg.y) < 5) {
            this.explodeKeg(keg, now);
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const fort of this.forts.values()) {
            if (fort.captured) continue;
            if (Math.hypot(shot.x - fort.x, shot.y - fort.y) < fort.radius) {
              this.damageFort(fort, shot.damage, now);
              hit = true;
              break;
            }
          }
        }
        if (!hit) {
          for (const npc of this.npcs.values()) {
            if (!npc.alive) continue;
            if (Math.hypot(shot.x - npc.x, shot.y - npc.y) < (npc.role === "boss" ? 11 : 7)) {
              this.damageNpc(npc, shot.damage, now);
              hit = true;
              break;
            }
          }
        }
        if (!hit && this.kraken?.alive && Math.hypot(shot.x - this.kraken.x, shot.y - this.kraken.y) < 14) {
          this.damageKraken(shot.damage, now);
          hit = true;
        }
        if (!hit && this.pvp) {
          for (const sailor of seaLink.sailors) {
            if (sailor.id.endsWith(`:${seaLink.session}`)) continue;
            if (Math.hypot(shot.x - sailor.x, shot.y - sailor.y) < 8) {
              this.floater("PvP hit", sailor.x, sailor.y, "#fb7185");
              hit = true;
              break;
            }
          }
        }
      } else if (Math.hypot(shot.x - this.player.x, shot.y - this.player.y) < PLAYER_RADIUS + 1.8) {
        hit = true;
        if (canTakeDamage(now, this.shieldUntil, this.iframeUntil) && now >= this.dashUntil) {
          this.iframeUntil = now + 700;
          this.hurt("Cannon Hit");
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

  private damageFort(fort: LiveFort, damage: number, now: number): void {
    const hit = applyCannonHit(fort.hp, damage);
    fort.hp = hit.hp;
    fort.flashUntil = now + 140;
    this.galeCharge = addGaleCharge(this.galeCharge);
    this.floater(`-${hit.removed}`, fort.x, fort.y, "#fff7d6");
    this.punch(70, 0.35);
    this.burstBits(fort.x, fort.y, 4, "wood");
    if (hit.removed >= 16) this.hitStop(HIT_STOP_MS);
    if (!hit.sunk) return;
    if (this.contract?.contract.kind === "siege" && this.contract.contract.targetId === fort.id) {
      fort.hp = 0;
      fort.breached = true;
      if (!fort.captureRing) {
        fort.captureRing = makeCaptureRing();
        fort.captureRing.position.set(fort.x, 0.28, fort.y);
        this.scene.add(fort.captureRing);
      }
      fort.captureRing.visible = true;
      this.onToast?.("Fort breached · hold the capture ring");
      return;
    }
    this.finishConquer(fort);
  }

  private damageNpc(npc: LiveNpc, damage: number, now: number): void {
    const hit = applyCannonHit(npc.hp, damage);
    npc.hp = hit.hp;
    npc.flashUntil = now + 140;
    if (hasPerk(this.perks, "chain_shot")) npc.slowUntil = now + 1800;
    if (!this.galeBursting) this.galeCharge = addGaleCharge(this.galeCharge);
    if (npc.role === "boss" || npc.bounty) this.bossEngaged = true;
    this.floater(`-${hit.removed}`, npc.x, npc.y, "#fff7d6");
    this.punch(70, 0.32);
    this.burstBits(npc.x, npc.y, 5, "wood");
    if (hit.removed >= 16) this.hitStop(HIT_STOP_MS);
    if (!hit.sunk) return;
    npc.alive = false;
    npc.sinkUntil = now + SINK_ANIM_MS;
    this.noteKill();
    const gold = applyGoldMultiplier(
      Math.round(npc.gold * comboMultiplier(this.streak) * this.chainMult),
      this.elapsed(),
    );
    this.run = addGold(this.run, gold);
    this.floater(`+${gold} g`, npc.x, npc.y, "#f5b73b");
    this.burstBits(npc.x, npc.y, 8, "gold");
    if (npc.role === "boss" || npc.bounty) this.hitStop(HIT_STOP_MS + 5);
    if (npc.kind === "raider") this.run.rivalsSunk += 1;
    if (npc.role === "boss" || npc.role === "galleon" || npc.role === "captain" || npc.gold >= 80) {
      this.spawnLoot({ id: `loot:repair:${npc.id}:${now}`, x: npc.x + 10, y: npc.y - 8, gold: 0, kind: "repair" });
    }
    if (npc.bounty && this.contract) {
      const next = noteBounty(this.contract, npc.id);
      if (next.complete && !this.contract.complete) this.completeContract(next);
      else this.contract = next;
    }
    if (npc.bounty) {
      this.voyageMemory = rememberSunk(this.voyageMemory, npc.id);
      this.openPerkDraft();
    }
    audio.play("coin");
  }

  private explodeKeg(keg: LiveKeg, now: number): void {
    keg.alive = false;
    keg.mesh.visible = false;
    this.noteKill();
    this.hitStop(HIT_STOP_MS + 5);
    this.celebrate(keg.x, keg.y);
    this.burstBits(keg.x, keg.y, 10, "wood");
    const fort = this.forts.get(keg.fortId);
    if (fort && !fort.captured && !fort.breached) this.damageFort(fort, Math.round(fort.maxHp * 0.3), now);
    for (const other of this.kegs.values()) {
      if (!other.alive || other.id === keg.id) continue;
      if (Math.hypot(other.x - keg.x, other.y - keg.y) < 80) this.explodeKeg(other, now);
    }
  }

  private finishConquer(fort: LiveFort): void {
    const next = conquerFort(fort);
    fort.captured = next.captured;
    fort.hp = 0;
    fort.flagFlip = performance.now();
    fort.mesh.visible = true;
    const gold = applyGoldMultiplier(Math.round(fortReward(fort) * comboMultiplier(this.streak) * this.chainMult), this.elapsed());
    this.run = addGold(this.run, gold);
    this.run.fortsRaided += 1;
    this.fortsConquered += 1;
    this.noteKill();
    this.conquerBanner = conquerToast(gold);
    this.conquerUntil = performance.now() + 2800;
    this.floater(`+${gold} g`, fort.x, fort.y, "#f5b73b");
    this.spawnLoot({ id: `loot:conquer:${fort.id}`, x: fort.x + fort.radius * 0.7, y: fort.y + 8, gold: 40, kind: "crate" });
    this.celebrate(fort.x, fort.y);
    audio.play("coin");
    this.applyConquerLook(fort);
    this.voyageMemory = rememberConquered(this.voyageMemory, fort.id);
    if (this.contract) {
      const noted = noteSiege(this.contract, fort.id);
      if (noted.complete && !this.contract.complete) this.completeContract(noted);
      else this.contract = noted;
    }
    this.openPerkDraft();
  }

  private completeContract(progress: ContractProgress): void {
    this.contract = progress;
    const gold = applyGoldMultiplier(Math.round(progress.contract.reward * this.chainMult), this.elapsed());
    this.run = addGold(this.run, gold);
    this.run.contractsCompleted += 1;
    this.pendingChain = true;
    this.onToast?.(`Contract complete · +${gold} g`);
    this.openPerkDraft();
  }

  private openPerkDraft(): void {
    if (this.perkDraft.length || this.screen === "perks") return;
    this.perkDraft = draftPerks(this.perks.owned);
    this.paused = true;
    this.screen = "perks";
    this.onScreen?.(this.screen);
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

  private restoreFortLook(fort: LiveFort): void {
    fort.mesh.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material) || !("color" in mesh.material)) return;
      if (mesh.name === "flag") (mesh.material as THREE.MeshStandardMaterial).color.set("#ef4444");
      if (mesh.name === "roof") (mesh.material as THREE.MeshStandardMaterial).color.set("#ef4444");
      if (mesh.name === "conquer-ring" && "opacity" in mesh.material) {
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    });
    const bar = fort.mesh.getObjectByName("hp-bar");
    if (bar) bar.visible = true;
  }

  private collectLoot(dt: number): void {
    const level = this.profile.upgrades.astrolabe;
    const snap = snapRadius(level);
    const reach = pickupRadius(level) + pickupBonus(this.perks);
    for (const item of this.loot.values()) {
      if (item.taken) continue;
      if (item.kind === "relic") {
        const dist = Math.hypot(item.x - this.player.x, item.y - this.player.y);
        if (item.ring) {
          item.ring.position.set(item.x, 0.22, item.y);
          const mat = item.ring.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.45 + Math.sin(performance.now() / 180) * 0.3;
        }
        const nowSalvage = performance.now();
        if (dist <= 16) {
          if (!item.salvageFrom) item.salvageFrom = nowSalvage;
          item.salvageMs = nowSalvage - item.salvageFrom;
        } else {
          item.salvageFrom = 0;
          item.salvageMs = 0;
        }
        if (item.salvageMs < 1500) continue;
      } else {
        const pulled = magnetPull(item, this.player, dt, snap);
        item.x = pulled.x;
        item.y = pulled.y;
        item.mesh.position.set(item.x, 0, item.y);
      }
      if (
        item.kind === "relic" ||
        Math.hypot(item.x - this.player.x, item.y - this.player.y) <= reach ||
        canCollect(item, this.player, level)
      ) {
        item.taken = true;
        item.mesh.visible = false;
        this.voyageMemory = rememberCollected(this.voyageMemory, item.id);
        if (item.kind === "repair") {
          this.run.hull = Math.min(this.run.maxHull, this.run.hull + 1);
          this.floater("+1 ♥", item.x, item.y, "#34d399");
          this.burstBits(item.x, item.y, 4, "gold");
        } else if (item.gold > 0) {
          if (item.kind === "relic" || item.gold >= 70) this.noteKill();
          const gold = applyGoldMultiplier(Math.round(item.gold * comboMultiplier(this.streak) * this.chainMult), this.elapsed());
          this.run = addGold(this.run, gold);
          this.floater(`+${gold} g`, item.x, item.y, "#f5b73b");
          this.burstBits(item.x, item.y, 4, "gold");
        } else if (hasPerk(this.perks, "powder_kegs")) {
          for (const npc of this.npcs.values()) {
            if (npc.alive && Math.hypot(npc.x - item.x, npc.y - item.y) < 18) this.damageNpc(npc, 36, performance.now());
          }
        }
        if (item.kind === "relic") {
          this.run.relicsCollected += 1;
          if (item.ring) item.ring.visible = false;
          this.spawnAmbush();
          if (this.contract && item.region) {
            const noted = noteRelic(this.contract, item.region);
            if (noted.complete && !this.contract.complete) this.completeContract(noted);
            else this.contract = noted;
          }
        }
        audio.play("coin");
      }
    }
  }

  private hurt(source: string): void {
    const hit = applyHeartHit(this.run.hull, 1);
    this.run.hull = hit.hull;
    if (source === "Cannon Hit" || source === "Kraken") this.bossEngaged = true;
    this.damageText = `${source}  -${hit.removed} ♥`;
    this.damageUntil = performance.now() + 900;
    this.playerFlashUntil = performance.now() + 140;
    this.floater(`-${hit.removed} ♥`, this.player.x, this.player.y, "#fb7185");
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

  private spawnIsle(isle: IslandProp): void {
    if (this.isles.has(isle.id)) return;
    const mesh = makeIsland(isle.radius, isle.kind === "reef", isle.silhouette, isle.hillScale);
    mesh.position.set(isle.x, 0, isle.y);
    this.scene.add(mesh);
    this.isles.set(isle.id, { ...isle, mesh });
  }

  private spawnFort(fort: ArchipelagoWorld["forts"][number]): void {
    if (this.forts.has(fort.id)) return;
    const mesh = makeFort(this.models, fort.radius, fort.stars);
    mesh.position.set(fort.x, 0, fort.y);
    this.scene.add(mesh);
    this.forts.set(fort.id, {
      id: fort.id,
      name: fort.name,
      x: fort.x,
      y: fort.y,
      radius: fort.radius,
      stars: fort.stars,
      vaultGold: fort.vaultGold,
      hp: fort.hp,
      maxHp: fort.hp,
      region: fort.region,
      captured: false,
      breached: false,
      captureMs: 0,
      mesh,
      cycle: idleCycle(),
      flashUntil: 0,
      flagFlip: 0,
      lastFireAt: 0,
    });
  }

  private spawnLoot(drop: LootProp, region?: RegionId): void {
    if (this.loot.has(drop.id)) return;
    const mesh =
      drop.kind === "relic" ? makeBuoy() : drop.kind === "repair" ? makeRepairCrate() : this.models.clone(drop.kind === "barrel" ? "barrel" : "chest");
    if (drop.kind === "relic") {
      mesh.traverse((child) => {
        const part = child as THREE.Mesh;
        if (part.isMesh && !Array.isArray(part.material) && "color" in part.material) {
          (part.material as THREE.MeshStandardMaterial).color.set("#22d3ee");
          if ("emissive" in part.material) (part.material as THREE.MeshStandardMaterial).emissive.set("#0891b2");
        }
      });
    }
    mesh.position.set(drop.x, 0, drop.y);
    this.scene.add(mesh);
    let ring: THREE.Mesh | undefined;
    if (drop.kind === "relic") {
      ring = makeRelicRing();
      ring.position.set(drop.x, 0.22, drop.y);
      this.scene.add(ring);
    }
    this.loot.set(drop.id, { ...drop, taken: false, mesh, region, salvageMs: 0, salvageFrom: 0, ring });
  }

  private spawnKeg(id: string, fortId: string, x: number, y: number): void {
    if (this.kegs.has(id)) return;
    const mesh = makeKeg();
    mesh.position.set(x, 0, y);
    this.scene.add(mesh);
    this.kegs.set(id, { id, fortId, x, y, alive: true, mesh });
  }

  private spawnNpc(npc: ArchipelagoWorld["npcs"][number]): void {
    if (this.npcs.has(npc.id)) return;
    const mesh = this.models.clone("ship");
    const convoy = npc.id.startsWith("npc:convoy");
    const tint = convoy ? 0xb45309 : npc.role === "merchant" ? 0x0f766e : npc.role === "boss" || npc.bounty ? 0x7f1d1d : npc.role === "fireship" ? 0x9a3412 : 0x7f1d1d;
    tintShip(mesh, tint);
    if (npc.role === "boss") {
      mesh.scale.multiplyScalar(1.45);
      mesh.add(makeBossAura());
    }
    if (convoy) mesh.add(makeLabelSprite(npc.name, "#b45309", "#fff7d6"));
    else if (npc.role !== "merchant") mesh.add(makeLabelSprite(npc.name, "#7f1d1d", "#fff1f2"));
    else mesh.add(makeLabelSprite(npc.name, "#0f766e", "#ecfeff"));
    mesh.position.set(npc.x, 0, npc.y);
    this.scene.add(mesh);
    this.npcs.set(npc.id, {
      id: npc.id,
      name: npc.name,
      role: npc.role,
      kind: npc.role === "merchant" ? "merchant" : "raider",
      region: npc.region,
      x: npc.x,
      y: npc.y,
      heading: npc.heading,
      hp: npc.hp,
      maxHp: npc.hp,
      gold: npc.gold,
      bounty: Boolean(npc.bounty),
      alive: true,
      slowUntil: 0,
      mesh,
      cycle: idleCycle(),
      flashUntil: 0,
      lastFireAt: 0,
      homeX: npc.x,
      homeY: npc.y,
      sinkUntil: 0,
    });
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
      pvp: this.pvp,
      emote: performance.now() < this.localEmoteUntil ? this.localEmote : "",
    });
    const seen = new Set<string>();
    for (const sailor of seaLink.sailors) {
      if (sailor.id.endsWith(`:${seaLink.session}`)) continue;
      seen.add(sailor.id);
      let mesh = this.remote.get(sailor.id);
      if (!mesh) {
        mesh = this.models.clone("ship");
        brightenSails(mesh);
        dressRemoteSailor(mesh, sailor.id.length % 2 === 0);
        mesh.add(makeLabelSprite(displayHandle(sailor.handle), "#0e7490", "#ecfeff"));
        this.scene.add(mesh);
        this.remote.set(sailor.id, mesh);
      }
      mesh.position.set(sailor.x, 0, sailor.y);
      mesh.rotation.y = -sailor.heading + Math.PI / 2;
      if (sailor.speed > 4 && this.remoteWakes.length < 36) {
        const wake = makeCyanWake();
        wake.position.set(sailor.x - Math.cos(sailor.heading) * 8, 0.12, sailor.y - Math.sin(sailor.heading) * 8);
        this.scene.add(wake);
        this.remoteWakes.push(wake);
      }
      if (sailor.emote) {
        this.remoteSpeech.set(sailor.id, { text: sailor.emote, until: performance.now() + 2800 });
      }
    }
    for (const [id, mesh] of this.remote) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        this.remote.delete(id);
      }
    }
    for (const event of seaLink.takeEvents()) {
      if (event.id && event.id.endsWith(`:${seaLink.session}`)) continue;
      if (event.type === "emote") {
        const text = event.text || "Ahoy!";
        if (event.id) this.remoteSpeech.set(event.id, { text, until: performance.now() + 2800 });
        this.onToast?.(`${text}`);
      }
      if (event.type === "beacon") this.onToast?.(`Beacon · ${event.island_name || "charted isle"}`);
      if (event.type === "broadside" && event.x !== undefined && event.y !== undefined) {
        this.splash(event.x, event.y);
      }
    }
  }

  private draw(): void {
    const now = performance.now();
    const tod = timeOfDay(this.elapsed());
    const region = regionAt(this.player.x, this.player.y);
    const timeUniform = this.oceanMat.uniforms.uTime;
    if (timeUniform) timeUniform.value = now / 1000;
    const chop = this.oceanMat.uniforms.uChop;
    if (chop) chop.value = region.id === "storm_belt" ? 1.7 : 1;
    const shallow = this.oceanMat.uniforms.uShallow;
    const deep = this.oceanMat.uniforms.uDeep;
    if (shallow) shallow.value.set(tod.phase === "day" ? region.shallow : tod.shallow);
    if (deep) deep.value.set(tod.phase === "day" ? region.deep : tod.deep);
    const warmth = this.oceanMat.uniforms.uWarmth;
    if (warmth) warmth.value = region.id === "ember_caldera" && tod.phase === "day" ? 0.55 : 0;
    this.hemi.intensity = tod.light;
    this.renderer.setClearColor(new THREE.Color(tod.phase === "day" ? region.shallow : tod.sky), 1);
    const scenic = this.screen === "title" || this.screen === "harbor" || this.screen === "sunk" || this.screen === "board";
    const short = Math.min(window.innerWidth, window.innerHeight) < 500;
    const harborView = this.screen === "harbor" || this.screen === "sunk" || this.screen === "board";
    const inWind = this.screen === "sail" && Boolean(windStreamAt(this.player.x, this.player.y, this.world.windStreams));
    const view = (harborView ? (short ? 176 : 214) : short ? 142 : 158) * (inWind ? 1.12 : 1);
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
    }
    this.animateWorld(now);
    this.drawTelegraphs(now);
    this.shieldRing.position.set(this.player.x, 0.3, this.player.y);
    this.shieldRing.visible = spawnShieldActive(now, this.shieldUntil) && this.screen === "sail";
    this.aimLine.position.set(this.player.x + Math.cos(this.aim) * 16, 0.22, this.player.y + Math.sin(this.aim) * 16);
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
    this.tickParticles(now);
    this.floaters = this.floaters.filter((item) => now < item.until);
    this.drawGhostTrail();
    this.renderer.render(this.scene, this.camera);
  }

  private drawGhostTrail(): void {
    if (!this.showGhosts) {
      if (!this.ghostDrawn) return;
      for (const mesh of this.ghostMeshes) this.scene.remove(mesh);
      this.ghostMeshes = [];
      this.ghostDrawn = false;
      return;
    }
    if (this.ghostDrawn) return;
    const path = this.ghostTrail.length ? this.ghostTrail : this.loadGhostTrail();
    for (const point of path) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.6, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x99f6e4, transparent: true, opacity: 0.38, depthWrite: false }),
      );
      mesh.position.set(point.x, 0.6, point.y);
      this.scene.add(mesh);
      this.ghostMeshes.push(mesh);
    }
    this.ghostDrawn = true;
  }

  private loadGhostTrail(): { x: number; y: number }[] {
    try {
      const raw = localStorage.getItem("galewake.ghostTrail");
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { x: number; y: number }[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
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
    if (comboMultiplier(this.streak) >= 1.5) {
      (wake.material as THREE.MeshBasicMaterial).color.set("#f5b73b");
    }
    wake.position.set(this.player.x - Math.cos(this.player.heading) * 8, 0.12, this.player.y - Math.sin(this.player.heading) * 8);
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
    const next = nextCombo(this.streak, now, this.streakUntil);
    this.streak = next.streak;
    this.streakUntil = next.until;
  }

  private noteBiome(): void {
    const name = biomeNameAt(this.player.x, this.player.y);
    if (name !== this.biomeName) {
      this.biomeName = name;
      this.regionToast = `Entering ${name}`;
      this.regionUntil = performance.now() + 2600;
    }
  }

  private noteNight(): void {
    if (this.nightSpawned || timeOfDay(this.elapsed()).phase === "day") return;
    this.nightSpawned = true;
    this.spawnNpc({
      id: "npc:prowler-1",
      name: "Night Prowler",
      role: "prowler",
      region: regionAt(this.player.x, this.player.y).id,
      x: this.player.x + 260,
      y: this.player.y - 190,
      heading: 0,
      hp: 80,
      gold: 90,
    });
    this.onToast?.("Night Prowlers on the water · richer gold");
  }

  private samplePath(): void {
    const now = performance.now();
    if (now - this.lastPathSample < 400) return;
    this.lastPathSample = now;
    this.ghostPath.push({ x: this.player.x, y: this.player.y });
    if (this.ghostPath.length > 80) this.ghostPath.shift();
  }

  private nearBuoy(): boolean {
    return this.world.landmarks.some(
      (mark) => mark.kind === "buoy" && Math.hypot(this.player.x - mark.x, this.player.y - mark.y) <= BUOY_DOCK_RADIUS,
    );
  }

  private screenToWorld(cx: number, cy: number): { x: number; y: number } {
    const { w, h } = this.viewSize();
    const ndc = new THREE.Vector2((cx / w) * 2 - 1, -(cy / h) * 2 + 1);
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
      sx: (v.x * 0.5 + 0.5) * this.viewSize().w,
      sy: (-v.y * 0.5 + 0.5) * this.viewSize().h,
    };
  }

  private buildHud(): HudState {
    const now = performance.now();
    const tod = timeOfDay(this.elapsed());
    const radar = [
      { x: 0, y: 0, kind: "harbor" },
      ...[...this.forts.values()].map((f) => ({ x: f.x, y: f.y, kind: f.captured ? "conquered" : "fort" })),
      ...[...this.npcs.values()]
        .filter((n) => n.alive)
        .map((n) => ({ x: n.x, y: n.y, kind: n.id.startsWith("npc:convoy") ? "convoy" : "raider" })),
      ...[...this.loot.values()]
        .filter((item) => !item.taken)
        .map((item) => ({ x: item.x, y: item.y, kind: item.kind === "repair" ? "repair" : "loot" })),
      ...seaLink.sailors.filter((s) => !s.id.endsWith(`:${seaLink.session}`)).map((s) => ({ x: s.x, y: s.y, kind: "player" })),
    ];
    if (this.kraken?.alive) radar.push({ x: this.kraken.x, y: this.kraken.y, kind: "kraken" });
    if (this.waypoint) radar.push({ x: this.waypoint.x, y: this.waypoint.y, kind: "waypoint" });
    return {
      screen: this.screen,
      hull: this.run.hull,
      maxHull: this.run.maxHull,
      banked: this.profile.bankedGold,
      unbanked: this.run.unbankedGold,
      shieldMs: spawnShieldRemaining(now, this.shieldUntil),
      iframe: flashing(now, this.iframeUntil),
      dockReady: inHarborRing(this.player, HARBOR_DOCK_RADIUS) || this.nearBuoy(),
      nearHarbor: Math.hypot(this.player.x, this.player.y) <= HARBOR_NEAR_RADIUS,
      dashRatio: dashCooldownRatio(now, this.dashReadyAt, dashCooldownMs(shipClassById(this.profile.shipClass).dashCooldownMs, this.perks)),
      muted: audio.isMuted(),
      paused: this.paused,
      usingTouch: this.usingTouch,
      objective: contractObjective(this.contract, this.player.x, this.player.y),
      fortName: this.contract?.contract.targetName ?? "Open Sea",
      fortDist: this.contract ? Math.hypot(this.contract.contract.x - this.player.x, this.contract.contract.y - this.player.y) : 0,
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      aim: this.aim,
      live: seaLink.live,
      damageText: now < this.damageUntil ? this.damageText : "",
      sunkLost: this.sunkLost,
      runMs: this.elapsed(),
      fortsRaided: this.run.fortsRaided,
      rivalsSunk: this.run.rivalsSunk,
      streak: this.streak,
      streakMult: comboMultiplier(this.streak),
      comboLabel: comboLabel(this.streak),
      galeCharge: this.galeCharge,
      galeReady: galeReady(this.galeCharge),
      shipClass: this.profile.shipClass ?? "sloop",
      chainIndex: this.chainIndex,
      chainMult: this.chainMult,
      touchUi: this.usingTouch || (typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900)),
      biomeName: this.biomeName,
      regionToast: now < this.regionUntil ? this.regionToast : "",
      conquerToast: now < this.conquerUntil ? this.conquerBanner : "",
      fortsConquered: this.fortsConquered,
      pickupRange: magnetStats(this.profile.upgrades.astrolabe).range + pickupBonus(this.perks),
      timeLabel: tod.label,
      goldMult: tod.multiplier,
      perks: this.perks.owned,
      perkDraft: this.perkDraft,
      contracts: this.offered,
      activeContract: this.contract,
      waypoint: this.waypoint,
      mapCenter: this.mapCenter,
      beacon: this.contractBeacon(),
      boss: this.bossHud(),
      windStream: windStreamAt(this.player.x, this.player.y, this.world.windStreams) ? "⛵ WIND STREAM +55%" : "",
      pvp: this.pvp,
      speech: this.speechHud(),
      salvageLabel: this.contract?.contract.kind === "salvage" ? `Relics ${this.contract.progress}/${this.contract.contract.needed}` : "",
      briefing: now < this.briefingUntil && this.contract ? contractBriefing(this.contract.contract) : "",
      floaters: this.floaters.map((item) => ({ ...this.worldToScreenPoint(item.x, item.y), text: item.text, color: item.color })),
      radar,
      chart: {
        forts: [...this.forts.values()],
        rivals: [
          ...[...this.npcs.values()].filter((n) => n.alive && n.kind === "raider").map((n) => ({ x: n.x, y: n.y })),
          ...seaLink.sailors.filter((s) => !s.id.endsWith(`:${seaLink.session}`)).map((s) => ({ x: s.x, y: s.y })),
        ],
        loot: [...this.loot.values()].filter((item) => !item.taken).map((item) => ({ x: item.x, y: item.y })),
        landmarks: this.world.landmarks.map((mark) => ({ x: mark.x, y: mark.y, name: mark.name, kind: mark.kind })),
      },
    };
  }

  private contractBeacon(): HudState["beacon"] {
    if (this.screen !== "sail") return null;
    const trackingBank = Boolean(this.waypoint && this.contract?.complete);
    const goal =
      this.contract && !this.contract.complete
        ? { x: this.contract.contract.x, y: this.contract.contract.y }
        : this.waypoint;
    if (!goal) return null;
    const { w, h } = this.viewSize();
    const target = this.worldToScreenPoint(goal.x, goal.y);
    const dx = target.sx - w / 2;
    const dy = target.sy - h / 2;
    const angle = Math.atan2(dy, dx);
    const compact = h <= 440;
    const left = compact ? 168 : 228;
    const right = 128;
    const top = compact ? 168 : 228;
    const bottom = 118;
    const half = 28;
    const label = 20;
    const dist = Math.hypot(goal.x - this.player.x, goal.y - this.player.y);
    const onScreen = targetOnScreen(target.sx, target.sy, w, h);
    if (!shouldShowBeacon({ dist, onScreen })) return null;
    const sx = Math.min(w - right - half, Math.max(left + half, target.sx));
    const sy = Math.min(h - bottom - half - label, Math.max(top + half, target.sy));
    return {
      sx,
      sy,
      angle,
      dist: Math.round(dist),
      icon: trackingBank ? "⚓" : this.contract?.contract.icon ?? "➤",
    };
  }

  private bossHud(): HudState["boss"] {
    if (this.contract?.contract.kind !== "bounty") return null;
    const boss = this.npcs.get(this.contract.contract.targetId);
    if (!boss || !boss.alive) return null;
    const dist = Math.hypot(boss.x - this.player.x, boss.y - this.player.y);
    if (!shouldShowBossBar({ dist, engaged: this.bossEngaged })) return null;
    return { name: boss.name, hp: boss.hp, maxHp: boss.maxHp };
  }

  private speechHud(): HudState["speech"] {
    const now = performance.now();
    const items: HudState["speech"] = [];
    if (this.localEmote && now < this.localEmoteUntil) {
      const point = this.worldToScreenPoint(this.player.x, this.player.y);
      items.push({ id: "local", text: this.localEmote, sx: point.sx, sy: point.sy - 36 });
    }
    for (const sailor of seaLink.sailors) {
      if (sailor.id.endsWith(`:${seaLink.session}`)) continue;
      const bubble = this.remoteSpeech.get(sailor.id);
      const text = bubble && now < bubble.until ? bubble.text : sailor.emote;
      if (!text) continue;
      const point = this.worldToScreenPoint(sailor.x, sailor.y);
      items.push({ id: sailor.id, text, sx: point.sx, sy: point.sy - 36 });
    }
    return items;
  }

  private tickCapture(dt: number): void {
    for (const fort of this.forts.values()) {
      if (!fort.breached || fort.captured) continue;
      const inside = Math.hypot(this.player.x - fort.x, this.player.y - fort.y) < fort.radius + 12;
      fort.captureMs = inside ? fort.captureMs + dt * 1000 : 0;
      if (fort.captureRing) fort.captureRing.visible = true;
      if (fort.captureMs >= 2000) this.finishConquer(fort);
    }
  }

  private tickWorldEvent(now: number): void {
    if (!this.eventAt || now < this.eventAt || this.screen !== "sail") return;
    this.eventAt = now + 38000 + Math.random() * 7000;
    const roll = Math.random();
    if (roll < 0.34) {
      const x = this.player.x + 70;
      const y = this.player.y - 40;
      this.spawnLoot({ id: `loot:event:${now}`, x, y, gold: 64, kind: "crate" });
      this.waypoint = { x, y, name: "Treasure Barge" };
      this.onToast?.("Treasure Barge Spotted Nearby!");
      this.regionToast = "Treasure Barge Spotted Nearby!";
    } else if (roll < 0.67) {
      this.eventBoostUntil = now + 8000;
      this.onToast?.("Storm Squall Approaching — 2× Speed!");
      this.regionToast = "Storm Squall Approaching — 2× Speed!";
    } else {
      this.spawnAmbush();
      this.onToast?.("Rival Raider Ambush!");
      this.regionToast = "Rival Raider Ambush!";
    }
    this.regionUntil = now + 2800;
  }

  private tickConvoy(now: number): void {
    if (this.screen !== "sail") return;
    if (!this.convoyAt) this.convoyAt = now + 28000;
    if (now < this.convoyAt) return;
    this.convoyAt = now + 48000;
    this.launchConvoy(now);
  }

  private launchConvoy(now: number): void {
    const lanes = [
      { x: -240, y: 60, heading: -0.28 },
      { x: 40, y: -260, heading: 2.35 },
      { x: 280, y: 140, heading: 3.42 },
      { x: -80, y: 300, heading: 1.18 },
    ];
    const lane = lanes[this.convoyLane % lanes.length]!;
    this.convoyLane += 1;
    const x = lane.x;
    const y = lane.y;
    const heading = lane.heading;
    this.spawnNpc({
      id: `npc:convoy:galleon:${Math.round(now)}`,
      name: "Cursed Merchant Galleon",
      role: "galleon",
      region: regionAt(x, y).id,
      x,
      y,
      heading,
      hp: 110,
      gold: 180,
    });
    this.spawnNpc({
      id: `npc:convoy:escort-a:${Math.round(now)}`,
      name: "Convoy Escort",
      role: "skirmisher",
      region: regionAt(x, y).id,
      x: x + 28,
      y: y + 18,
      heading,
      hp: 42,
      gold: 40,
    });
    this.spawnNpc({
      id: `npc:convoy:escort-b:${Math.round(now)}`,
      name: "Convoy Escort",
      role: "skirmisher",
      region: regionAt(x, y).id,
      x: x - 24,
      y: y + 22,
      heading,
      hp: 42,
      gold: 40,
    });
    this.onToast?.("Cursed Merchant Convoy spotted — gold on the horizon!");
    this.regionToast = "Cursed Merchant Convoy";
    this.regionUntil = now + 2800;
  }

  private tickKraken(now: number): void {
    if (this.screen !== "sail") return;
    const region = regionAt(this.player.x, this.player.y).id;
    if (!this.kraken && (region === "storm_belt" || region === "dreadspire_atoll") && Math.random() < 0.004) {
      this.launchKraken(this.player.x + 16, this.player.y + 10, now);
    }
    if (!this.kraken) return;
    if (now > this.kraken.until) {
      this.clearKraken();
      return;
    }
    if (!this.kraken.alive || now < this.kraken.telegraphUntil) return;
    const dist = Math.hypot(this.player.x - this.kraken.x, this.player.y - this.kraken.y);
    if (dist < 16 && now >= this.dashUntil && canTakeDamage(now, this.shieldUntil, this.iframeUntil)) {
      this.iframeUntil = now + 800;
      this.hurt("Kraken");
    }
  }

  private launchKraken(x: number, y: number, now: number): void {
    this.clearKraken();
    const ring = makeKrakenTelegraph();
    ring.position.set(x, 0.2, y);
    this.scene.add(ring);
    const tentacles = [0, 1, 2].map((i) => {
      const tentacle = makeKrakenTentacle();
      tentacle.position.set(x + Math.cos(i * 2.1) * 8, 0, y + Math.sin(i * 2.1) * 8);
      tentacle.visible = false;
      this.scene.add(tentacle);
      return tentacle;
    });
    this.kraken = { x, y, until: now + 9000, telegraphUntil: now + 1400, hp: 48, alive: true, ring, tentacles };
    this.onToast?.("Kraken tentacles rising — Dash or Gale Burst!");
    this.regionToast = "Kraken Ambush";
    this.regionUntil = now + 2600;
  }

  private damageKraken(damage: number, now: number): void {
    if (!this.kraken?.alive) return;
    this.kraken.hp -= damage;
    this.floater(`-${damage}`, this.kraken.x, this.kraken.y, "#ddd6fe");
    if (this.kraken.hp > 0) return;
    this.kraken.alive = false;
    const gold = applyGoldMultiplier(Math.round(70 * comboMultiplier(this.streak) * this.chainMult), this.elapsed());
    this.run = addGold(this.run, gold);
    this.floater(`+${gold} g`, this.kraken.x, this.kraken.y, "#f5b73b");
    this.burstBits(this.kraken.x, this.kraken.y, 8, "gold");
    this.spawnLoot({ id: `loot:repair:kraken:${now}`, x: this.kraken.x + 8, y: this.kraken.y, gold: 0, kind: "repair" });
    this.clearKraken();
  }

  private blastKraken(now: number): void {
    if (!this.kraken?.alive) return;
    if (Math.hypot(this.player.x - this.kraken.x, this.player.y - this.kraken.y) > 28) return;
    this.damageKraken(48, now);
  }

  private clearKraken(): void {
    if (!this.kraken) return;
    this.scene.remove(this.kraken.ring);
    for (const tentacle of this.kraken.tentacles) this.scene.remove(tentacle);
    this.kraken = null;
  }

  private tickWindFx(now: number): void {
    const stream = windStreamAt(this.player.x, this.player.y, this.world.windStreams);
    if (!stream) return;
    if (now > this.windToastUntil) {
      this.windToastUntil = now + 1600;
    }
    if (Math.random() < 0.35) {
      const mesh = makeCyanWake();
      mesh.position.set(this.player.x - Math.cos(this.player.heading) * 6, 0.2, this.player.y - Math.sin(this.player.heading) * 6);
      this.scene.add(mesh);
      this.wakes.push(mesh);
    }
  }

  private spawnAmbush(): void {
    const id = `npc:ambush:${Math.round(performance.now())}`;
    this.spawnNpc({
      id,
      name: "Skirmisher Ambush",
      role: "skirmisher",
      region: regionAt(this.player.x, this.player.y).id,
      x: this.player.x + 186,
      y: this.player.y - 148,
      heading: Math.PI,
      hp: 40,
      gold: 36,
    });
  }

  private animateWorld(now: number): void {
    const beam = this.harborMesh.getObjectByName("lighthouse-beam");
    if (beam) beam.rotation.y = now / 900;
    const t = now / 1000;
    for (const bird of this.birds) {
      const ang = t * 0.7 + bird.phase;
      bird.mesh.position.set(bird.cx + Math.cos(ang) * bird.radius, 16 + Math.sin(ang * 2) * 1.4, bird.cy + Math.sin(ang) * bird.radius);
      bird.mesh.rotation.y = -ang;
    }
    for (let i = 0; i < this.embers.length; i += 1) {
      const ember = this.embers[i]!;
      ember.position.y = 34 + ((t * 6 + i * 1.7) % 16);
      ember.position.x = 640 + Math.sin(t + i) * 4;
    }
    for (const ribbon of this.currents) {
      const mat = ribbon.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.28 + Math.sin(now / 240) * 0.16;
    }
    for (const stream of this.windMeshes) {
      stream.visible = this.screen === "sail" || this.screen === "paused" || this.screen === "map";
      stream.traverse((node) => {
        if (node.name === "wind-chevron") {
          node.position.z += 0.18;
          const parent = stream;
          const lane = parent.children.find((child) => child.name === "wind-lane") as THREE.Mesh | undefined;
          const length = lane ? (lane.geometry as THREE.PlaneGeometry).parameters.height : 200;
          if (node.position.z > length / 2) node.position.z = -length / 2;
        }
        if (node.name === "wind-lane" && "opacity" in ((node as THREE.Mesh).material as THREE.MeshBasicMaterial)) {
          ((node as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(now / 220) * 0.08;
        }
      });
    }
    this.scene.traverse((node) => {
      if (node.name === "pennant-cloth") node.rotation.y = Math.sin(now / 280 + node.position.x) * 0.35;
      if (node.name === "harbor-lantern") node.position.y = 3.5 + Math.sin(now / 360 + node.position.x) * 0.08;
    });
    this.remoteWakes = this.remoteWakes.filter((wake) => {
      const mat = wake.material as THREE.MeshBasicMaterial;
      mat.opacity *= 0.95;
      if (mat.opacity < 0.05) {
        this.scene.remove(wake);
        return false;
      }
      return true;
    });
    if (this.kraken) {
      const pulse = 0.45 + Math.sin(now / 140) * 0.25;
      (this.kraken.ring.material as THREE.MeshBasicMaterial).opacity = this.kraken.alive ? pulse : 0;
      for (const tentacle of this.kraken.tentacles) {
        tentacle.visible = this.kraken.alive && now > this.kraken.telegraphUntil;
        tentacle.position.y = Math.sin(now / 180) * 0.6;
        tentacle.rotation.y = now / 700;
      }
    }
    const pulse = 0.5 + Math.sin(now / 280) * 0.18;
    for (const isle of this.isles.values()) {
      const foam = isle.mesh.getObjectByName("foam-ring") as THREE.Mesh | undefined;
      if (foam && "opacity" in (foam.material as THREE.MeshBasicMaterial)) {
        (foam.material as THREE.MeshBasicMaterial).opacity = pulse;
        foam.scale.setScalar(1 + Math.sin(now / 420) * 0.03);
      }
    }
    for (const keg of this.kegs.values()) {
      if (!keg.alive) continue;
      const ring = keg.mesh.getObjectByName("keg-danger") as THREE.Mesh | undefined;
      if (ring && "opacity" in (ring.material as THREE.MeshBasicMaterial)) {
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(now / 160) * 0.28;
      }
    }
    if (this.whirlpool) {
      const outer = this.whirlpool.getObjectByName("whirl-outer");
      const inner = this.whirlpool.getObjectByName("whirl-inner");
      if (outer) outer.rotation.z = now / 700;
      if (inner) inner.rotation.z = -now / 420;
    }
    for (const child of this.scenery) {
      child.traverse((node) => {
        if (node.name === "wreck-lantern") node.position.y = 3.4 + Math.sin(now / 320 + node.position.x) * 0.35;
        if (node.name === "tattered-sail") node.rotation.y = Math.sin(now / 500) * 0.18;
        if (node.name === "lava-vein" && "emissiveIntensity" in ((node as THREE.Mesh).material as THREE.MeshStandardMaterial)) {
          ((node as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = 0.8 + Math.sin(now / 180) * 0.35;
        }
      });
    }
  }

  private refreshShipLook(): void {
    if (this.playerMesh) dressShipClass(this.playerMesh, this.profile.shipClass ?? "sloop");
    if (this.titleShip) dressShipClass(this.titleShip, this.profile.shipClass ?? "sloop");
  }

  private hitStop(ms: number): void {
    this.hitStopUntil = Math.max(this.hitStopUntil, performance.now() + ms);
  }

  private spawnMuzzle(): void {
    const flash = makeMuzzleFlash();
    flash.position.set(this.player.x + Math.cos(this.aim) * 8, 2.2, this.player.y + Math.sin(this.aim) * 8);
    this.scene.add(flash);
    this.bursts.push({ mesh: flash, until: performance.now() + 90 });
  }

  private burstBits(x: number, y: number, count: number, kind: "wood" | "gold"): void {
    for (let i = 0; i < count; i += 1) {
      const mesh = kind === "gold" ? makeGoldSpark() : makeSplinter();
      mesh.position.set(x, 1.6, y);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 18,
        vy: 6 + Math.random() * 10,
        vz: (Math.random() - 0.5) * 18,
        until: performance.now() + 520,
      });
    }
  }

  private tickParticles(now: number): void {
    this.particles = this.particles.filter((bit) => {
      bit.mesh.position.x += bit.vx * 0.016;
      bit.mesh.position.y += bit.vy * 0.016;
      bit.mesh.position.z += bit.vz * 0.016;
      bit.vy -= 18 * 0.016;
      if (now > bit.until) {
        this.scene.remove(bit.mesh);
        return false;
      }
      return true;
    });
  }

  private tickSinking(now: number): void {
    for (const npc of this.npcs.values()) {
      if (!npc.sinkUntil) continue;
      const left = npc.sinkUntil - now;
      if (left <= 0) {
        npc.mesh.visible = false;
        npc.sinkUntil = 0;
        continue;
      }
      const t = 1 - left / SINK_ANIM_MS;
      npc.mesh.visible = true;
      npc.mesh.rotation.z = t * 1.15;
      npc.mesh.position.y = -t * 4.2;
      if (Math.random() < 0.2) this.splash(npc.x + (Math.random() - 0.5) * 4, npc.y + (Math.random() - 0.5) * 4);
    }
  }

  private tickWhirlpool(dt: number): void {
    const pull = (x: number, y: number, strength: number) => {
      const dx = WHIRLPOOL_X - x;
      const dy = WHIRLPOOL_Y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4 || dist > WHIRLPOOL_RADIUS) return { x, y };
      const force = ((WHIRLPOOL_RADIUS - dist) / WHIRLPOOL_RADIUS) * strength * dt;
      return { x: x + (dx / dist) * force, y: y + (dy / dist) * force };
    };
    const player = pull(this.player.x, this.player.y, 28);
    this.player.x = player.x;
    this.player.y = player.y;
    for (const npc of this.npcs.values()) {
      if (!npc.alive) continue;
      const next = pull(npc.x, npc.y, 22);
      npc.x = next.x;
      npc.y = next.y;
    }
  }

  private publishHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHud < 80) return;
    this.lastHud = now;
    this.onHud?.(this.buildHud());
  }
}

export interface BankStats {
  banked_gold: number;
  islands_charted: number;
  pvp_salvaged: number;
  contracts_completed: number;
  forts_conquered: number;
  relics_collected: number;
  night_multiplier: number;
}

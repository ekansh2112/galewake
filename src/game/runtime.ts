import type { BossId, EchoArtId, IslandId, SaveState, VoyageSummary } from "../core/types";
import type { Rect } from "../core/islandLayout";
import { GameSession } from "../core/gameSession";
import { createDefaultSaveStore } from "../core/saveStore";
import { ECHO_ARTS } from "../core/echoArts";
import { getIsland } from "../core/worldData";
import { haptics } from "../ui/haptics";
import { soundEngine } from "../audio/soundEngine";
import { MOBILE_HOW_TO_PLAY } from "../ui/howToPlay";
import type { JoystickVisual } from "../input/controls";

export type DefeatKind = "sea" | "island" | "boss";

export type OverlayId =
  | "none"
  | "howto"
  | "build"
  | "log"
  | "dialogue"
  | "claimed"
  | "defeat"
  | "ending";

export interface DialogueState {
  choiceId: string;
  speaker: string;
  role: string;
  text: string;
  portraitKey: string;
  optionA: { id: string; title: string; meta: string };
  optionB: { id: string; title: string; meta: string };
  /** Third stance (usually Broker) on choices that offer one. */
  optionC?: { id: string; title: string; meta: string };
  loreOnly?: boolean;
}

export interface ClaimedState {
  islandId: IslandId;
  bossId: BossId;
  artId: EchoArtId | null;
}

export interface GalewakeDebug {
  ready: boolean;
  scene: string;
  overlay: OverlayId;
  snapshot: () => SaveState;
  newVoyage: () => void;
  continueVoyage: () => Promise<void>;
  teleportNear: (islandId: IslandId) => void;
  dock: (islandId?: IslandId) => void;
  talk: () => void;
  choose: (optionId: string) => void;
  openLog: () => void;
  openBuild: () => void;
  closeOverlay: () => void;
  enterBoss: () => void;
  setSail: () => void;
  fireCannon: () => void;
  fireEcho: () => void;
  dash: () => void;
  attack: () => void;
  bossHp: () => number;
  bossTelegraph: () => boolean;
  hearts: () => number;
  gold: () => number;
  shipwreck: () => void;
  grantGold: (amount: number) => void;
  healFull: () => void;
  grantInvulnerability: (durationMs: number) => void;
  setHeat: (heat: number) => void;
  /** Jump the clock to a point in the day: 0.25 noon, 0.5 dusk, 0.75 midnight. */
  setDayPhase: (phase: number) => void;
  /** Hand the captain a treasure map to this island. */
  grantTreasureMap: (islandId?: IslandId) => void;
  /** Test hook: stand on this island's X. */
  placeAtTreasure: () => void;
  autosave: () => Promise<void>;
  teleportToBottle: () => void;
  placeNearPatrol: () => void;
  defeatNearestPatrol: () => void;
  placeForBroadside: () => void;
  placeAt: (x: number, y: number) => void;
  placeNearGuard: () => void;
  /** Test hook: hand over this island's three Wake Sigils. */
  grantSigils: () => void;
  placeNearBoss: () => void;
  setBossHp: (hp: number) => void;
  unlockEcho: (artId: EchoArtId) => void;
  returnToTitle: () => void;
  forceChoice: (choiceId: string, optionId: string) => void;
  retryDefeat: () => void;
  downPlayer: () => void;
  /** Test hook: set the price on the captain's head. */
  setBounty: (bounty: number) => void;
  /** Test hook: island only. Finish this island's trial step by step, or interact with a named spot. */
  trialAction: (action: string) => void;
}

export interface GalewakeInspection {
  scene: string;
  /** Time of day: day, dusk, night or dawn; night is 0 to 1. */
  timeOfDay?: string;
  night?: number;
  /** Sea: glowing night bottles that hold treasure maps. */
  mapBottles?: Array<{ x: number; y: number }>;
  /** The treasure map the captain holds. */
  treasure?: { islandId: IslandId; seed: number } | null;
  /** Island: where this island's X lies, if the map points here. */
  treasureAt?: { x: number; y: number } | null;
  overlay: OverlayId;
  player: { x: number; y: number };
  ship: { x: number; y: number };
  joystick: JoystickVisual;
  compassNeedleRad?: number;
  objectiveBanner?: string;
  camera?: { x: number; y: number };
  colliders: Rect[];
  water: Rect[];
  interactTarget: string | null;
  fontSizes: number[];
  texts: string[];
  hp: number;
  hudTop: number;
  howToPlayText: string;
  musicMuted: boolean;
  /** The song playing and how intense the music is (0 calm, 1 wanted, 2 chase). */
  music: { song: string; intensity: number };
  sfxMuted: boolean;
  hapticsMuted: boolean;
  hapticPulses: number;
  boss?: { x: number; y: number };
  missingTextures: string[];
  fogRevealed: number;
  heat: number;
  gold: number;
  echoCharge: number;
  echoSockets: Array<string | null>;
  rumors: string[];
  windglass: { gold: number; crimson: number; cyan: number } | null;
  chestsRemaining: number;
  guardsAlive: number;
  bossHp: number;
  bossPhase: number;
  bossDefeated: boolean;
  dashReady: boolean;
  claimedCount: number;
  ending: string | null;
  continueAvailable: boolean;
  patrolCount: number;
  patrolHp: number;
  invulnerable: boolean;
  nowMs: number;
  map?: { width: number; height: number };
  /** Island only: where the emulator checks walk to, read from the layout. */
  points?: Record<"spawn" | "npc" | "bossDoor" | "road" | "pier" | "garrison", { x: number; y: number }>;
  sigils?: number;
  gateOpen?: boolean;
  heatPhase?: string;
  invulnerableUntil: number;
  ui: Array<{ id: string; x: number; y: number; w: number; h: number }>;
  swingActive: boolean;
  lastDamage: number;
  lootPopup: string | null;
  marinesChasing: number;
  echoCooldown: number;
  bounty: number;
  bountyTier: number;
  /** Island extras: trial progress, monsters, hunters, layout points of the new features. */
  island?: Record<string, unknown>;
}

declare global {
  interface Window {
    __galewake?: GalewakeDebug;
    __GALEWAKE_DEBUG__?: GalewakeInspection;
  }
}

class GameRuntime {
  session: GameSession | null = null;
  continueSummary: VoyageSummary | null = null;
  overlay: OverlayId = "none";
  dialogue: DialogueState | null = null;
  claimed: ClaimedState | null = null;
  sceneKey = "boot";
  pendingIsland: IslandId | null = null;
  /** One-off line shown over the captain when an island loads. */
  islandNotice: string | null = null;
  pendingBoss: BossId | null = null;
  lastSalvageFee = 0;
  lastSalvageDock: IslandId = "lantern-quay";
  defeatKind: DefeatKind = "sea";
  debugActions: Partial<GalewakeDebug> = {};
  /** Set when bounty hunter ships first appear, so the sea can announce them once. */
  huntersSighted = false;
  inspection: Omit<
    GalewakeInspection,
    | "scene"
    | "overlay"
    | "fontSizes"
    | "texts"
    | "howToPlayText"
    | "musicMuted"
    | "music"
    | "sfxMuted"
    | "hapticsMuted"
    | "hapticPulses"
    | "missingTextures"
  > = {
    player: { x: 0, y: 0 },
    ship: { x: 0, y: 0 },
    joystick: { baseX: 128, baseY: 592, knobX: 128, knobY: 592, dx: 0, dy: 0, active: false },
    compassNeedleRad: -Math.PI / 2,
    objectiveBanner: "",
    colliders: [],
    water: [],
    interactTarget: null,
    hp: 0,
    hudTop: 18,
    fogRevealed: 0,
    heat: 0,
    gold: 0,
    echoCharge: 0,
    echoSockets: [null, null],
    rumors: [],
    windglass: null,
    chestsRemaining: 0,
    guardsAlive: 0,
    bossHp: 0,
    bossPhase: 0,
    bossDefeated: false,
    dashReady: true,
    claimedCount: 0,
    ending: null,
    continueAvailable: false,
    patrolCount: 0,
    patrolHp: 0,
    invulnerable: false,
    nowMs: 0,
    invulnerableUntil: 0,
    ui: [],
    swingActive: false,
    lastDamage: 0,
    lootPopup: null,
    marinesChasing: 0,
    echoCooldown: 0,
    bounty: 0,
    bountyTier: 0,
  };

  async boot(): Promise<GameSession> {
    const store = await createDefaultSaveStore();
    this.session = new GameSession(store, 11);
    this.continueSummary = await store.continueSummary();
    this.publishDebug();
    return this.session;
  }

  requireSession(): GameSession {
    if (!this.session) {
      throw new Error("Game session is not ready");
    }
    return this.session;
  }

  startNewVoyage(): void {
    const session = this.requireSession();
    session.startNewVoyage();
    const home = getIsland("lantern-quay");
    session.undockToSea({ x: home.position.x + 80, y: home.position.y + 210 }, -1.2);
    this.overlay = "none";
    this.dialogue = null;
    this.claimed = null;
    this.continueSummary = session.continueSummary();
    soundEngine.playMusic("sea");
    this.publishDebug();
  }

  async continueExisting(): Promise<void> {
    const session = this.requireSession();
    await session.continueVoyage();
    this.overlay = "none";
    this.publishDebug();
  }

  sessionFields() {
    const session = this.session;
    if (!session) {
      return {
        fogRevealed: 0,
        heat: 0,
        gold: 0,
        echoCharge: 0,
        echoSockets: [null, null] as Array<string | null>,
        rumors: [] as string[],
        windglass: null as { gold: number; crimson: number; cyan: number } | null,
        claimedCount: 0,
        ending: null as string | null,
        continueAvailable: this.continueSummary !== null,
        hp: 0,
        invulnerable: false,
        nowMs: 0,
        invulnerableUntil: 0,
        bounty: 0,
        bountyTier: 0,
      };
    }
    const snap = session.snapshot;
    const art = snap.echo.sockets[0];
    const reading = session.windglass();
    return {
      fogRevealed: Math.round(session.fogOfWar.explorationPercent() * 1000),
      heat: snap.heat,
      gold: snap.gold,
      echoCharge: art ? (snap.echo.charge[art] ?? 0) : 0,
      echoSockets: [...snap.echo.sockets],
      rumors: [...snap.rumors.collectedIds],
      windglass: {
        gold: reading.gold.bearingRad,
        crimson: reading.crimson.bearingRad,
        cyan: reading.cyan.bearingRad,
      },
      claimedCount: snap.claimedIslandIds.length,
      ending: snap.ending,
      continueAvailable: this.continueSummary !== null,
      hp: snap.player.hearts,
      invulnerable: session.now < snap.player.invulnerableUntil,
      nowMs: session.now,
      invulnerableUntil: snap.player.invulnerableUntil,
      bounty: session.bounty,
      bountyTier: session.bountyTier() as number,
    };
  }

  activeEchoName(): string {
    const art = this.requireSession().snapshot.echo.sockets[0];
    return art ? ECHO_ARTS[art].name.toUpperCase() : "LOCKED";
  }

  activeEchoColor(): number {
    const art = this.requireSession().snapshot.echo.sockets[0];
    if (!art) return 0x64748b;
    if (art === "cinderwake") return 0xff7a22;
    if (art === "tidebreaker") return 0x2ce6ff;
    if (art === "ash-shadow") return 0x9e6bff;
    return 0x36e6f5;
  }

  publishDebug(): void {
    const runtime = this;
    window.__galewake = {
      ready: this.session !== null,
      get scene() {
        return runtime.sceneKey;
      },
      get overlay() {
        return runtime.overlay;
      },
      snapshot: () => runtime.requireSession().snapshot,
      newVoyage: () => runtime.debugActions.newVoyage?.(),
      continueVoyage: async () => {
        await runtime.debugActions.continueVoyage?.();
      },
      teleportNear: (islandId) => runtime.debugActions.teleportNear?.(islandId),
      dock: (islandId) => runtime.debugActions.dock?.(islandId),
      talk: () => runtime.debugActions.talk?.(),
      choose: (optionId) => runtime.debugActions.choose?.(optionId),
      openLog: () => runtime.debugActions.openLog?.(),
      openBuild: () => runtime.debugActions.openBuild?.(),
      closeOverlay: () => runtime.debugActions.closeOverlay?.(),
      enterBoss: () => runtime.debugActions.enterBoss?.(),
      setSail: () => runtime.debugActions.setSail?.(),
      fireCannon: () => runtime.debugActions.fireCannon?.(),
      fireEcho: () => runtime.debugActions.fireEcho?.(),
      dash: () => runtime.debugActions.dash?.(),
      attack: () => runtime.debugActions.attack?.(),
      bossHp: () => runtime.debugActions.bossHp?.() ?? 0,
      bossTelegraph: () => runtime.debugActions.bossTelegraph?.() ?? false,
      hearts: () => runtime.requireSession().snapshot.player.hearts,
      gold: () => runtime.requireSession().snapshot.gold,
      shipwreck: () => runtime.debugActions.shipwreck?.(),
      grantGold: (amount) => runtime.debugActions.grantGold?.(amount),
      healFull: () => runtime.debugActions.healFull?.(),
      grantInvulnerability: (durationMs) => runtime.debugActions.grantInvulnerability?.(durationMs),
      setHeat: (heat) => runtime.debugActions.setHeat?.(heat),
      setDayPhase: (phase) => runtime.requireSession().setDayPhase(phase),
      grantTreasureMap: (islandId) => runtime.requireSession().grantTreasureMap(islandId),
      placeAtTreasure: () => runtime.debugActions.placeAtTreasure?.(),
      autosave: async () => {
        await runtime.debugActions.autosave?.();
      },
      teleportToBottle: () => runtime.debugActions.teleportToBottle?.(),
      placeNearPatrol: () => runtime.debugActions.placeNearPatrol?.(),
      defeatNearestPatrol: () => runtime.debugActions.defeatNearestPatrol?.(),
      placeForBroadside: () => runtime.debugActions.placeForBroadside?.(),
      placeAt: (x, y) => runtime.debugActions.placeAt?.(x, y),
      placeNearGuard: () => runtime.debugActions.placeNearGuard?.(),
      grantSigils: () => runtime.debugActions.grantSigils?.(),
      placeNearBoss: () => runtime.debugActions.placeNearBoss?.(),
      setBossHp: (hp) => runtime.debugActions.setBossHp?.(hp),
      unlockEcho: (artId) => runtime.debugActions.unlockEcho?.(artId),
      returnToTitle: () => runtime.debugActions.returnToTitle?.(),
      forceChoice: (choiceId, optionId) => runtime.debugActions.forceChoice?.(choiceId, optionId),
      retryDefeat: () => runtime.debugActions.retryDefeat?.(),
      downPlayer: () => runtime.debugActions.downPlayer?.(),
      setBounty: (bounty) => {
        const session = runtime.requireSession();
        session.addBounty(bounty - session.bounty);
      },
      trialAction: (action) => runtime.debugActions.trialAction?.(action),
    };
    this.publishInspection(this.inspection);
  }

  publishInspection(
    partial: Omit<
      GalewakeInspection,
      | "scene"
      | "overlay"
      | "fontSizes"
      | "texts"
      | "howToPlayText"
      | "musicMuted"
    | "music"
      | "sfxMuted"
      | "hapticsMuted"
      | "hapticPulses"
    | "hapticPulses"
      | "missingTextures"
    >,
  ): void {
    this.inspection = { ...this.inspection, ...partial };
    const fontSizes: number[] = [];
    const texts: string[] = [];
    const missingTextures: string[] = [];
    const scenes = (window as unknown as { __galewakeGame?: { scene?: { getScenes: (active: boolean) => Array<{ children?: { list: unknown[] } }> } } }).__galewakeGame;
    const active = scenes?.scene?.getScenes(true) ?? [];
    for (const scene of active) {
      // Walk into containers too: the party menu keeps its button labels inside them.
      const list: unknown[] = [...(scene.children?.list ?? [])];
      for (let i = 0; i < list.length; i += 1) {
        const child = list[i];
        const container = child as { type?: string; list?: unknown[]; visible?: boolean };
        if (container.type === "Container" && container.visible !== false) list.push(...(container.list ?? []));
        const text = child as { type?: string; text?: string; style?: { fontSize?: string }; visible?: boolean; alpha?: number };
        if (text.type === "Text" && text.style?.fontSize && text.visible !== false && (text.alpha ?? 1) > 0.05) {
          fontSizes.push(Number.parseFloat(text.style.fontSize));
          if (text.text) texts.push(text.text);
        }
        const sprite = child as { texture?: { key?: string }; type?: string };
        if (sprite.texture?.key === "__MISSING") {
          missingTextures.push(sprite.texture.key);
        }
      }
    }
    window.__GALEWAKE_DEBUG__ = {
      scene: this.sceneKey,
      overlay: this.overlay,
      ...partial,
      fontSizes,
      texts,
      missingTextures,
      howToPlayText: MOBILE_HOW_TO_PLAY,
      musicMuted: soundEngine.musicMuted,
      music: { song: soundEngine.currentSong, intensity: soundEngine.musicIntensity },
      sfxMuted: soundEngine.sfxMuted,
      hapticsMuted: haptics.muted,
      hapticPulses: haptics.pulses,
    };
  }
}

export const runtime = new GameRuntime();

export function echoSigil(artId: EchoArtId | null): string {
  if (artId === "cinderwake") return "sigil_cinder";
  if (artId === "tidebreaker") return "sigil_tide";
  if (artId === "ash-shadow") return "sigil_ash";
  return "sigil_tempest";
}

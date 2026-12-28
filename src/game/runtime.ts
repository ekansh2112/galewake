import type { BossId, EchoArtId, IslandId, SaveState, VoyageSummary } from "../core/types";
import { GameSession } from "../core/gameSession";
import { createDefaultSaveStore } from "../core/saveStore";
import { ECHO_ARTS } from "../core/echoArts";
import { getIsland } from "../core/worldData";
import { soundEngine } from "../audio/soundEngine";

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
}

declare global {
  interface Window {
    __galewake?: GalewakeDebug;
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
  pendingBoss: BossId | null = null;
  lastSalvageFee = 0;
  lastSalvageDock: IslandId = "lantern-quay";
  debugActions: Partial<GalewakeDebug> = {};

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

  activeEchoName(): string {
    const art = this.requireSession().snapshot.echo.sockets[0];
    return art ? ECHO_ARTS[art].name.toUpperCase() : "NO ECHO";
  }

  activeEchoColor(): number {
    const art = this.requireSession().snapshot.echo.sockets[0];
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

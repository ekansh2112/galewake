import "./styles/game.css";
import { unlockAudio } from "./audio/audio";
import { createProfile } from "./core/economy";
import { loadProfile, saveProfile } from "./core/storage";
import type { CaptainProfile, ModuleId } from "./core/types";
import { applyUpgrade } from "./core/upgrades";
import { Game } from "./engine/Game";
import { applyHarborPlayer } from "./net/api";
import {
  harbor,
  harborBank,
  harborSink,
  harborUpgrade,
  refreshWorld,
  seaLink,
  startHarborWatch,
  syncGoogle,
  syncGuest,
} from "./net/harbor";
import { Overlay } from "./ui/overlay";

const uiRoot = document.getElementById("ui-root");
const gameRoot = document.getElementById("game-root");
if (!uiRoot || !gameRoot) throw new Error("Missing roots");

const canvas = document.createElement("canvas");
canvas.id = "sea";
gameRoot.append(canvas);

let profile = loadProfile();
const overlay = new Overlay(uiRoot, profile);
let game: Game | null = null;
let boot: Promise<Game> | null = null;

function applyProfile(next: CaptainProfile): void {
  profile = next;
  saveProfile(next);
  overlay.setProfile(next);
  game?.setProfile(next);
}

async function ensureGame(next: CaptainProfile, persist = true): Promise<Game> {
  if (persist) applyProfile(next);
  if (!boot) {
    boot = (async () => {
      game = new Game(canvas, next);
      overlay.attach(game);
      game.onBank = (amount, nextProfile) => {
        applyProfile(nextProfile);
        if (amount <= 0) return;
        void harborBank(nextProfile, {
          banked_gold: amount,
          islands_charted: 0,
          pvp_salvaged: game?.run.rivalsSunk ?? 0,
          discoveries: [],
          waypoint_passes: [],
        }).then((synced) => applyProfile({ ...synced, bankedGold: Math.max(synced.bankedGold, nextProfile.bankedGold) }));
      };
      game.onSink = (lost, nextProfile) => {
        applyProfile(nextProfile);
        void harborSink(nextProfile, {
          lost_gold: lost,
          islands_charted: 0,
          pvp_salvaged: 0,
        }).then((synced) => applyProfile({ ...synced, bankedGold: nextProfile.bankedGold }));
      };
      await game.start();
      game.showTitle();
      bindDebug(game);
      return game;
    })();
  }
  const current = await boot;
  current.setProfile(next);
  return current;
}

async function startVoyage(kind: "guest" | "google"): Promise<void> {
  unlockAudio();
  if (kind === "google") await tryGoogle();
  const handle = profile?.handle || "@sailor";
  const next = profile?.handle ? profile : createProfile(handle);
  const current = await ensureGame(next);
  current.play();
  void syncCaptain(next.handle, next);
}

async function tryGoogle(): Promise<void> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (!clientId) return;
  const google = (window as unknown as {
    google?: {
      accounts: {
        id: {
          initialize: (opts: { client_id: string; callback: (res: { credential: string }) => void }) => void;
          prompt: () => void;
        };
      };
    };
  }).google;
  if (!google) return;
  await new Promise<void>((resolve) => {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (res) => {
        const current = profile ?? createProfile("captain");
        void syncGoogle(res.credential, current).then((next) => {
          applyProfile(next);
          resolve();
        });
      },
    });
    google.accounts.id.prompt();
    window.setTimeout(() => resolve(), 1200);
  });
}

async function syncCaptain(handle: string, current: CaptainProfile): Promise<void> {
  let next = await syncGuest(handle, current);
  next = await refreshWorld(next);
  applyProfile(next);
  overlay.setLive(harbor.world?.live_sailors || seaLink.live || 142);
  if (harbor.awake) seaLink.connect(next.handle);
}

window.addEventListener("pointerdown", () => unlockAudio());
window.addEventListener("keydown", () => unlockAudio());

window.addEventListener("galewake:play", (event) => {
  const kind = (event as CustomEvent<"guest" | "google">).detail;
  void startVoyage(kind);
});

window.addEventListener("galewake:upgrade", (event) => {
  const module = (event as CustomEvent<ModuleId>).detail;
  if (!profile || !game) return;
  void (async () => {
    const remote = await harborUpgrade(module);
    if (remote) {
      applyProfile(applyHarborPlayer(profile!, remote));
      overlay.screen = "harbor";
      overlay.render();
      return;
    }
    const result = applyUpgrade(profile!.upgrades, module, profile!.bankedGold);
    if (!result) return;
    applyProfile({ ...profile!, upgrades: result.upgrades, bankedGold: result.bankedGold });
    overlay.screen = "harbor";
    overlay.render();
  })();
});

void refreshWorld(createProfile("sailor")).then(() => {
  overlay.setLive(harbor.world?.live_sailors || seaLink.live || 142);
});

startHarborWatch(() => {
  overlay.setLive(harbor.world?.live_sailors || seaLink.live || 142);
  if (profile?.handle) void syncCaptain(profile.handle, profile);
  else {
    void refreshWorld(createProfile("sailor")).then(() => {
      overlay.setLive(harbor.world?.live_sailors || seaLink.live || 142);
    });
  }
});

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
if (googleClientId) {
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  document.head.append(script);
}

function bindDebug(current: Game): void {
  window.__galewake = {
    getState: () => current.debug(),
    fire: () => current.fire(),
    dash: () => current.dash(),
    dock: () => current.dock(),
    toggleMap: () => current.toggleMap(),
    teleport: (x: number, y: number) => current.teleport(x, y),
    play: () => current.play(),
    sailOut: () => current.sailOut(),
    conquerNearestFort: () => current.conquerNearestFort(),
    forceSink: () => current.forceSink(),
    grantCarried: (gold: number) => current.grantCarried(gold),
    nearestFortPos: () => current.nearestFortPos(),
    nearestLoot: () => current.nearestLoot(),
    lootById: (id: string) => current.lootById(id),
    nearestRaiderPos: () => current.nearestRaiderPos(),
    clearShield: () => current.clearShield(),
    sampleBiomes: () => current.sampleBiomes(),
    getHud: () => current.getHud(),
    aimAt: (x: number, y: number) => current.aimAt(x, y),
    worldToScreen: (x: number, y: number) => current.worldToScreen(x, y),
  };
}

declare global {
  interface Window {
    __galewakeReady?: boolean;
    __galewake?: {
      getState: () => ReturnType<Game["debug"]>;
      fire: () => void;
      dash: () => void;
      dock: () => boolean;
      toggleMap: () => void;
      teleport: (x: number, y: number) => void;
      play: () => void;
      sailOut: () => void;
      conquerNearestFort: () => boolean;
      forceSink: () => void;
      grantCarried: (gold: number) => void;
      nearestFortPos: () => { x: number; y: number; hp: number; captured: boolean } | null;
      nearestLoot: () => { id: string; x: number; y: number; gold: number } | null;
      lootById: (id: string) => { id: string; x: number; y: number; gold: number; taken: boolean } | null;
      nearestRaiderPos: () => { x: number; y: number } | null;
      clearShield: () => void;
      sampleBiomes: () => ReturnType<Game["sampleBiomes"]>;
      getHud: () => ReturnType<Game["getHud"]>;
      aimAt: (x: number, y: number) => void;
      worldToScreen: (x: number, y: number) => { sx: number; sy: number };
    };
    __galewakeHarbor?: typeof harbor;
  }
}

window.__galewakeReady = false;
void ensureGame(profile ?? createProfile("sailor"), false);

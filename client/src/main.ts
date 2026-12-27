import "./styles/game.css";
import { unlockAudio } from "./audio/audio";
import { createProfile } from "./core/economy";
import { honestOnlineCount } from "./core/presence";
import { loadProfile, saveProfile } from "./core/storage";
import type { CaptainProfile, ModuleId } from "./core/types";
import { applyUpgrade } from "./core/upgrades";
import { Game } from "./engine/Game";
import { applyHarborPlayer, fetchVoyageBoard } from "./net/api";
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

function publishLive(): void {
  const wsLive = seaLink.connected ? seaLink.live : 0;
  const restLive = harbor.world?.live_sailors ?? 0;
  const live = honestOnlineCount(Math.max(wsLive, restLive), seaLink.connected);
  overlay.setLive(live);
}

async function ensureGame(next: CaptainProfile, persist = true): Promise<Game> {
  if (persist) applyProfile(next);
  if (!boot) {
    boot = (async () => {
      game = new Game(canvas, next);
      overlay.attach(game);
      game.onBank = (amount, nextProfile, stats) => {
        applyProfile(nextProfile);
        if (amount <= 0) return;
        void harborBank(nextProfile, {
          ...stats,
          discoveries: [],
          waypoint_passes: [],
        }).then((result) => {
          if (result.error) overlay.setError(result.error);
          applyProfile({
            ...result.profile,
            bankedGold: result.error ? nextProfile.bankedGold : result.profile.bankedGold,
          });
        });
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
  const next = profile?.handle ? profile : createProfile("sailor");
  const current = await ensureGame(next);
  current.play();
  void syncCaptain(next.handle, next);
}

async function tryGoogle(): Promise<void> {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (!clientId) {
    overlay.setError("Google sign-in is not configured. Continuing as guest.");
    return;
  }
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
  if (!google) {
    overlay.setError("Google sign-in could not load. Continuing as guest.");
    return;
  }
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
  if (harbor.awake) seaLink.connect(next.handle || handle);
  publishLive();
  try {
    overlay.voyageRows = await fetchVoyageBoard();
  } catch {
    overlay.voyageRows = [];
  }
}

window.addEventListener("pointerdown", () => unlockAudio());
window.addEventListener("keydown", () => unlockAudio());

window.addEventListener("galewake:play", (event) => {
  const kind = (event as CustomEvent<"guest" | "google">).detail;
  void startVoyage(kind);
});

window.addEventListener("galewake:ship", (event) => {
  const id = (event as CustomEvent<import("./core/ships").ShipClassId>).detail;
  if (!profile || !game) return;
  const unlocked = profile.unlockedShips ?? ["sloop"];
  if (unlocked.includes(id)) game.selectShipClass(id);
  else game.unlockShipClass(id);
  applyProfile(game.profile);
  overlay.screen = "harbor";
  overlay.render();
});

window.addEventListener("galewake:upgrade", (event) => {
  const module = (event as CustomEvent<ModuleId>).detail;
  if (!profile || !game) return;
  void (async () => {
    const remote = await harborUpgrade(module);
    if (remote.status === "ok") {
      applyProfile(applyHarborPlayer(profile!, remote.player));
      overlay.screen = "harbor";
      overlay.render();
      return;
    }
    if (remote.status === "rejected") {
      overlay.setError(remote.error);
      overlay.screen = "harbor";
      overlay.render();
      return;
    }
    const result = applyUpgrade(profile!.upgrades, module, profile!.bankedGold);
    if (!result) {
      overlay.setError("Not enough banked gold for that fitting.");
      return;
    }
    applyProfile({ ...profile!, upgrades: result.upgrades, bankedGold: result.bankedGold });
    overlay.screen = "harbor";
    overlay.render();
  })();
});

seaLink.onPresence = () => publishLive();

void (async () => {
  const guest = profile ?? createProfile("sailor");
  const next = await syncGuest(guest.handle || "sailor", guest);
  applyProfile(next);
  await refreshWorld(next);
  if (harbor.awake) seaLink.connect(next.handle || guest.handle || "@sailor");
  publishLive();
})();

startHarborWatch(() => {
  publishLive();
  if (profile?.handle) void syncCaptain(profile.handle, profile);
  else {
    void refreshWorld(createProfile("sailor")).then(() => {
      publishLive();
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
    play: () => current.play(),
    sailOut: () => current.sailOut(),
    getHud: () => current.getHud(),
    chooseContract: (id: string) => current.chooseContract(id),
    pickPerk: (id) => current.pickPerk(id),
    nearestFortPos: () => current.nearestFortPos(),
    nearestRaiderPos: () => current.nearestRaiderPos(),
    nearestLoot: () => current.nearestLoot(),
    lootById: (id: string) => current.lootById(id),
    sampleRegions: () => current.sampleRegions(),
    worldToScreen: (x: number, y: number) => current.worldToScreen(x, y),
    aimAt: (x: number, y: number) => current.aimAt(x, y),
    teleport: (x: number, y: number) => current.teleport(x, y),
    clearShield: () => current.clearShield(),
    galeBurst: () => current.galeBurst(),
    pushDeeper: () => current.pushDeeper(),
    sailToBank: () => current.sailToBank(),
    unlockShipClass: (id: import("./core/ships").ShipClassId) => current.unlockShipClass(id),
    selectShipClass: (id: import("./core/ships").ShipClassId) => current.selectShipClass(id),
    grantBanked: (amount: number) => current.grantBanked(amount),
    fillGale: () => current.fillGale(),
    forceCombo: (streak: number) => current.forceCombo(streak),
    completeActiveContract: () => current.completeActiveContract(),
    visitShipyard: () => current.visitShipyard(),
    emote: (text: string) => current.emote(text),
    setPvp: (on: boolean) => current.setPvp(on),
    grantPerk: (id: import("./core/perks").PerkId) => current.grantPerk(id),
    spawnConvoy: () => current.spawnConvoy(),
    spawnKraken: () => current.spawnKraken(),
    spawnRepairCrate: (x?: number, y?: number) => current.spawnRepairCrate(x, y),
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
      play: () => void;
      sailOut: () => void;
      getHud: () => ReturnType<Game["getHud"]>;
      chooseContract: (id: string) => void;
      pickPerk: (id: import("./core/perks").PerkId) => void;
      nearestFortPos: () => ReturnType<Game["nearestFortPos"]>;
      nearestRaiderPos: () => ReturnType<Game["nearestRaiderPos"]>;
      nearestLoot: () => ReturnType<Game["nearestLoot"]>;
      lootById: (id: string) => ReturnType<Game["lootById"]>;
      sampleRegions: () => ReturnType<Game["sampleRegions"]>;
      worldToScreen: (x: number, y: number) => { sx: number; sy: number };
      aimAt: (x: number, y: number) => void;
      teleport: (x: number, y: number) => void;
      clearShield: () => void;
      galeBurst: () => void;
      pushDeeper: () => void;
      sailToBank: () => void;
      unlockShipClass: (id: import("./core/ships").ShipClassId) => boolean;
      selectShipClass: (id: import("./core/ships").ShipClassId) => boolean;
      grantBanked: (amount: number) => void;
      fillGale: () => void;
      forceCombo: (streak: number) => void;
      completeActiveContract: () => void;
      visitShipyard: () => void;
      emote: (text: string) => void;
      setPvp: (on: boolean) => void;
      grantPerk: (id: import("./core/perks").PerkId) => void;
      spawnConvoy: () => void;
      spawnKraken: () => void;
      spawnRepairCrate: (x?: number, y?: number) => void;
    };
    __galewakeHarbor?: typeof harbor;
  }
}

window.__galewakeReady = false;
void ensureGame(profile ?? createProfile("sailor"), false);

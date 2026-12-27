import Phaser from "phaser";
import "./styles/atlas.css";
import { applyUpgrade } from "./core/upgrades";
import { createProfile } from "./core/economy";
import { loadProfile, saveProfile } from "./core/storage";
import type { CaptainProfile, ModuleId } from "./core/types";
import { BootScene } from "./game/BootScene";
import { OceanScene } from "./game/OceanScene";
import { bus } from "./game/eventBus";
import {
  harbor,
  harborUpgrade,
  refreshRanks,
  refreshWorld,
  seaLink,
  startHarborWatch,
  syncGoogle,
  syncGuest,
} from "./net/harbor";
import { applyHarborPlayer } from "./net/api";
import { Overlay } from "./ui/overlay";
import { unlockAudio } from "./game/audio";

const uiRoot = document.getElementById("ui-root");
if (!uiRoot) throw new Error("UI root missing");

let profile = loadProfile();
const overlay = new Overlay(uiRoot, profile);
let game: Phaser.Game | null = null;

function ocean(): OceanScene | undefined {
  return game?.scene.getScene("ocean") as OceanScene | undefined;
}

function applyProfile(next: CaptainProfile): void {
  profile = next;
  saveProfile(next);
  overlay.setProfile(next);
  const scene = ocean();
  if (scene) scene.profile = next;
  bus.emit("profile", next);
}

function deviceRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2.5);
}

function crispCanvas(target: Phaser.Game): void {
  const dpr = deviceRatio();
  const width = Math.max(2, Math.round(window.innerWidth * dpr));
  const height = Math.max(2, Math.round(window.innerHeight * dpr));
  target.scale.resize(width, height);
  target.scale.setZoom(1 / dpr);
  target.canvas.style.width = `${window.innerWidth}px`;
  target.canvas.style.height = `${window.innerHeight}px`;
}

function startGame(next: CaptainProfile): void {
  applyProfile(next);
  if (game) {
    game.destroy(true);
    game = null;
  }
  const dpr = deviceRatio();
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-root",
    backgroundColor: "#28c7d4",
    width: Math.round(window.innerWidth * dpr),
    height: Math.round(window.innerHeight * dpr),
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      zoom: 1 / dpr,
    },
    render: {
      antialias: true,
      pixelArt: false,
      roundPixels: false,
      preserveDrawingBuffer: true,
    },
    scene: [BootScene, OceanScene],
    callbacks: {
      preBoot: (booting) => {
        booting.registry.set("profile", next);
      },
    },
  });
  crispCanvas(game);
  window.addEventListener("resize", () => {
    if (game) crispCanvas(game);
  });
}

async function syncCaptain(handle: string, current: CaptainProfile): Promise<void> {
  let next = await syncGuest(handle, current);
  next = await refreshWorld(next);
  applyProfile(next);
  await refreshRanks(next, next.lifetimeBanked);
  overlay.render();
  if (harbor.awake) seaLink.connect(next.handle);
}

window.addEventListener("pointerdown", () => unlockAudio(), { once: false });
window.addEventListener("keydown", () => unlockAudio(), { once: false });

bus.on("ui:guest", (handle) => {
  unlockAudio();
  const next = profile?.handle ? { ...profile, handle: createProfile(handle).handle } : createProfile(handle);
  startGame(next);
  bus.emit("screen", "port");
  void syncCaptain(handle, next);
});

bus.on("ui:google", () => {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (!clientId) {
    bus.emit("toast", "Google berth needs VITE_GOOGLE_CLIENT_ID. Guest sailing is ready now.");
    return;
  }
  const google = (window as unknown as { google?: { accounts: { id: {
    initialize: (opts: { client_id: string; callback: (res: { credential: string }) => void }) => void;
    prompt: () => void;
  } } } }).google;
  if (!google) {
    bus.emit("toast", "Google sign-in is still loading. Try again in a moment.");
    return;
  }
  google.accounts.id.initialize({
    client_id: clientId,
    callback: (res) => {
      const current = profile ?? createProfile("captain");
      void syncGoogle(res.credential, current).then((next) => {
        startGame(next);
        bus.emit("screen", "port");
        bus.emit("toast", "Google captain linked. Banked Gold and fittings stayed aboard.");
      });
    },
  });
  google.accounts.id.prompt();
});

bus.on("ui:upgrade", (module: ModuleId) => {
  if (!profile) return;
  void (async () => {
    const remote = await harborUpgrade(module);
    if (remote) {
      applyProfile(applyHarborPlayer(profile!, remote));
      bus.emit("toast", "Shipyard fitted a new module on The Albatross.");
      return;
    }
    const result = applyUpgrade(profile!.upgrades, module, profile!.bankedGold);
    if (!result) {
      bus.emit("toast", "Not enough banked Gold for that fitting.");
      return;
    }
    applyProfile({ ...profile!, upgrades: result.upgrades, bankedGold: result.bankedGold });
    bus.emit("toast", "Shipyard fitted a new module on The Albatross.");
  })();
});

bus.on("ui:openRanks", () => {
  overlay.screen = "ranks";
  if (profile) {
    void refreshRanks(profile, profile.lifetimeBanked).then(() => overlay.render());
  } else {
    overlay.render();
  }
});

bus.on("ui:homePort", () => {
  if (overlay.screen === "ranks") {
    overlay.screen = "port";
    overlay.render();
  }
});

bus.on("ui:setSail", () => {
  overlay.screen = "sail";
});

bus.on("profile", (next) => {
  profile = next;
});

if (profile?.handle) {
  startGame(profile);
  void syncCaptain(profile.handle, profile);
}

startHarborWatch(() => {
  bus.emit("harbor", { awake: true });
  if (profile?.handle) void syncCaptain(profile.handle, profile);
});

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
if (googleClientId) {
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  document.head.append(script);
}

declare global {
  interface Window {
    __galewakeReady?: boolean;
  }
}

window.__galewakeReady = true;

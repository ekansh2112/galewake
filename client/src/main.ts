import Phaser from "phaser";
import "./styles/atlas.css";
import { applyUpgrade } from "./core/upgrades";
import { createProfile } from "./core/economy";
import { loadProfile, saveProfile } from "./core/storage";
import type { CaptainProfile, ModuleId } from "./core/types";
import { BootScene } from "./game/BootScene";
import { OceanScene } from "./game/OceanScene";
import { bus } from "./game/eventBus";
import { Overlay } from "./ui/overlay";

const uiRoot = document.getElementById("ui-root");
if (!uiRoot) throw new Error("UI root missing");

let profile = loadProfile();
const overlay = new Overlay(uiRoot, profile);
let game: Phaser.Game | null = null;

function startGame(next: CaptainProfile): void {
  profile = next;
  saveProfile(next);
  overlay.setProfile(next);
  if (game) {
    game.destroy(true);
    game = null;
  }
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-root",
    backgroundColor: "#28c7d4",
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    render: {
      antialias: true,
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
}

bus.on("ui:guest", (handle) => {
  const next = profile?.handle ? { ...profile, handle: createProfile(handle).handle } : createProfile(handle);
  startGame(next);
  bus.emit("screen", "port");
});

bus.on("ui:google", () => {
  bus.emit("toast", "Google berth opens with the next harbor update. Guest sailing is ready now.");
});

bus.on("ui:upgrade", (module: ModuleId) => {
  if (!profile) return;
  const result = applyUpgrade(profile.upgrades, module, profile.bankedGold);
  if (!result) {
    bus.emit("toast", "Not enough banked Gold for that fitting.");
    return;
  }
  profile = { ...profile, upgrades: result.upgrades, bankedGold: result.bankedGold };
  saveProfile(profile);
  overlay.setProfile(profile);
  bus.emit("toast", "Shipyard fitted a new module on The Albatross.");
  const scene = game?.scene.getScene("ocean") as OceanScene | undefined;
  if (scene) scene.profile = profile;
});

bus.on("ui:openRanks", () => {
  overlay.screen = "ranks";
  overlay.render();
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

if (profile?.handle) {
  startGame(profile);
}

declare global {
  interface Window {
    __galewakeReady?: boolean;
  }
}

window.__galewakeReady = true;

import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { SeaScene } from "./scenes/SeaScene";
import { IslandScene } from "./scenes/IslandScene";
import { BossScene } from "./scenes/BossScene";
import { runtime } from "./game/runtime";
import { installA11yBridge } from "./ui/a11yBridge";

const FIRST_FRAME_MS = 4000;
const RENDERER_KEY = "galewake.renderer";

type BootWindow = Window & {
  __galewakeGame?: Phaser.Game;
  __galewakeFirstFrame?: boolean;
};

function bootWindow(): BootWindow {
  return window as BootWindow;
}

function markFirstFrame(): void {
  bootWindow().__galewakeFirstFrame = true;
}

function wantsCanvas(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get("renderer") === "canvas") {
      return true;
    }
    return sessionStorage.getItem(RENDERER_KEY) === "canvas";
  } catch {
    return false;
  }
}

function rememberCanvas(): void {
  try {
    sessionStorage.setItem(RENDERER_KEY, "canvas");
  } catch {
    // Session storage can be unavailable during a cold WebView start.
  }
}

function createGame(renderer: number): Phaser.Game {
  const game = new Phaser.Game({
    type: renderer,
    parent: "game-root",
    width: 1280,
    height: 720,
    backgroundColor: "#07141c",
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, TitleScene, SeaScene, IslandScene, BossScene],
    input: {
      keyboard: true,
      mouse: true,
      touch: true,
      activePointers: 3,
    },
  });
  bootWindow().__galewakeGame = game;
  game.events.once(Phaser.Core.Events.POST_RENDER, markFirstFrame);
  game.canvas?.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      rememberCanvas();
      window.location.reload();
    },
    { once: true },
  );
  return game;
}

function armWatchdog(game: Phaser.Game, allowCanvasFallback: boolean): void {
  window.setTimeout(() => {
    if (bootWindow().__galewakeFirstFrame) {
      return;
    }
    if (allowCanvasFallback) {
      rememberCanvas();
      game.destroy(true);
      const canvasGame = createGame(Phaser.CANVAS);
      installA11yBridge();
      armWatchdog(canvasGame, false);
      return;
    }
    window.location.reload();
  }, FIRST_FRAME_MS);
}

async function boot(): Promise<void> {
  await runtime.boot();
  const game = createGame(wantsCanvas() ? Phaser.CANVAS : Phaser.AUTO);
  installA11yBridge();
  armWatchdog(game, !wantsCanvas());
}

boot().catch((error: unknown) => {
  const root = document.getElementById("game-root");
  if (root) {
    root.textContent = error instanceof Error ? error.message : "Galewake failed to boot";
  }
});

import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { SeaScene } from "./scenes/SeaScene";
import { IslandScene } from "./scenes/IslandScene";
import { BossScene } from "./scenes/BossScene";
import { runtime } from "./game/runtime";
import { installA11yBridge } from "./ui/a11yBridge";

async function boot(): Promise<void> {
  await runtime.boot();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-root",
    width: 1280,
    height: 720,
    backgroundColor: "#07141c",
    // Phaser clamps every frame to 16.7 ms for 120 frames after boot, focus or resume
    // ("panic" cool-down), and swaps frames over 200 ms for an old value. Below 60 fps
    // that ran the whole game in slow motion, so pass real frame time through and let
    // frameDeltaMs cap hitches in one place.
    fps: { panicMax: 0, min: 2 },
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
  (window as unknown as { __galewakeGame?: Phaser.Game }).__galewakeGame = game;
  installA11yBridge();
}

boot().catch((error: unknown) => {
  const root = document.getElementById("game-root");
  if (root) {
    root.textContent = error instanceof Error ? error.message : "Galewake failed to boot";
  }
});

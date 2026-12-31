import Phaser from "phaser";
import { soundEngine } from "../audio/soundEngine";
import { haptics } from "./haptics";

// Shared "party" style kit: chunky raised buttons, see-through panels, outlined pixel text,
// pop-in motion and particle bursts. All art comes from one atlas (scripts/build-ui-atlas.mjs),
// drawn at 3 game px per art pixel.

export const PARTY_ATLAS = "party-ui";
export const PARTY_FONT = "'Pixelify Sans', 'Courier New', monospace";
export const PARTY_PX = 3;

export const PARTY_COLORS = {
  outline: "#1b1035",
  white: "#ffffff",
  yellow: "#ffe14a",
  cream: "#fff3c4",
} as const;

export type PartyButtonColor = "green" | "orange" | "purple" | "blue" | "gray";

// Nine-slice margins in art pixels, matching the atlas frames.
const BUTTON_SLICE = { left: 8, right: 8, top: 8, bottom: 10 } as const;
const PANEL_SLICE = 8;
// The raised lip sits under the face, so the face's visual centre is above the button's centre.
const FACE_OFFSET_Y = -6;
const SHADOW_DROP = 6;

export function loadPartyAssets(scene: Phaser.Scene): void {
  scene.load.atlas(PARTY_ATLAS, "assets/ui/party-ui.png", "assets/ui/party-ui.json");
  scene.load.atlas("world", "assets/world/world.png", "assets/world/world.json");
  scene.load.atlas("sea", "assets/sea/sea.png", "assets/sea/sea.json");
}

export function partyText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: string = PARTY_COLORS.white,
): Phaser.GameObjects.Text {
  const stroke = Math.max(4, Math.round(size / 5));
  return scene.add
    .text(x, y, text, {
      fontFamily: PARTY_FONT,
      fontSize: `${size}px`,
      fontStyle: "bold",
      color,
      stroke: PARTY_COLORS.outline,
      strokeThickness: stroke,
      align: "center",
      shadow: {
        offsetX: 0,
        offsetY: Math.max(2, Math.round(size / 12)),
        color: PARTY_COLORS.outline,
        fill: true,
        stroke: true,
      },
    })
    .setOrigin(0.5);
}

/**
 * Nine-slice baked once into its own small canvas texture at art-pixel size, then drawn as one
 * image scaled up. It looks the same with the WebGL and Canvas renderers (Phaser's NineSlice
 * object is WebGL only) and costs one draw per panel or button.
 */
export class PixelNine extends Phaser.GameObjects.Image {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    frameName: string,
    private boxW: number,
    private boxH: number,
    private slice: { left: number; right: number; top: number; bottom: number },
    centred: boolean,
  ) {
    super(scene, x, y, bakeNine(scene, frameName, boxW, boxH, slice));
    this.setOrigin(centred ? 0.5 : 0).setScale(PARTY_PX);
    scene.add.existing(this);
  }

  setFrameName(frameName: string): this {
    return this.setTexture(bakeNine(this.scene, frameName, this.boxW, this.boxH, this.slice));
  }
}

function bakeNine(
  scene: Phaser.Scene,
  frameName: string,
  boxW: number,
  boxH: number,
  slice: { left: number; right: number; top: number; bottom: number },
): string {
  // Whole art pixels only, so the slices meet without seams.
  const W = Math.round(boxW / PARTY_PX);
  const H = Math.round(boxH / PARTY_PX);
  const key = `nine:${frameName}:${W}x${H}`;
  if (scene.textures.exists(key)) return key;
  const base = scene.textures.getFrame(PARTY_ATLAS, frameName);
  const source = base.source.image as CanvasImageSource;
  const canvas = scene.textures.createCanvas(key, W, H);
  if (!canvas) return PARTY_ATLAS;
  const ctx = canvas.getContext();
  ctx.imageSmoothingEnabled = false;
  const { left: l, right: r, top: t, bottom: b } = slice;
  const fw = base.cutWidth;
  const fh = base.cutHeight;
  const cols = [
    [0, l, 0, l],
    [l, fw - l - r, l, W - l - r],
    [fw - r, r, W - r, r],
  ];
  const rows = [
    [0, t, 0, t],
    [t, fh - t - b, t, H - t - b],
    [fh - b, b, H - b, b],
  ];
  for (const [sy, sh, dy, dh] of rows) {
    for (const [sx, sw, dx, dw] of cols) {
      ctx.drawImage(source, base.cutX + sx!, base.cutY + sy!, sw!, sh!, dx!, dy!, dw!, dh!);
    }
  }
  canvas.refresh();
  canvas.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

function nine(
  scene: Phaser.Scene,
  frame: string,
  x: number,
  y: number,
  w: number,
  h: number,
  slice: { left: number; right: number; top: number; bottom: number },
  centred = true,
): PixelNine {
  return new PixelNine(scene, x, y, frame, w, h, slice, centred);
}

/** Panel with its top-left corner at x, y. */
export function partyPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): PixelNine {
  const s = PANEL_SLICE;
  return nine(scene, "panel", x, y, w, h, { left: s, right: s, top: s, bottom: s }, false);
}

/** Pink title ribbon centred on x, y. */
export function partyRibbon(scene: Phaser.Scene, x: number, y: number, w: number, h: number): PixelNine {
  return nine(scene, "ribbon", x, y, w, h, { left: 6, right: 6, top: 5, bottom: 5 });
}

export interface PartyButton {
  container: Phaser.GameObjects.Container;
  zone: Phaser.GameObjects.Zone;
  rect: { x: number; y: number; w: number; h: number };
  setColor(color: PartyButtonColor): void;
}

export interface PartyButtonOptions {
  color: PartyButtonColor;
  label?: string;
  labelSize?: number;
  sublabel?: string;
  icon?: string;
  /** Wait before running onPress, so the squash shows before a scene change. */
  delayMs?: number;
  onPress: () => void;
}

/** Big rounded raised button centred on cx, cy. Squashes on press and bounces back. */
export function partyButton(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: PartyButtonOptions,
): PartyButton {
  const container = scene.add.container(cx, cy);
  const shadow = nine(scene, "btn_shadow", 0, SHADOW_DROP, w, h, BUTTON_SLICE);
  const face = nine(scene, `btn_${opts.color}`, 0, 0, w, h, BUTTON_SLICE);
  container.add([shadow, face]);

  if (opts.icon) {
    container.add(scene.add.image(0, FACE_OFFSET_Y, PARTY_ATLAS, opts.icon).setScale(PARTY_PX));
  }
  if (opts.label) {
    const size = opts.labelSize ?? 28;
    if (opts.sublabel) {
      container.add(partyText(scene, 0, FACE_OFFSET_Y - 11, opts.label, size));
      container.add(partyText(scene, 0, FACE_OFFSET_Y + 16, opts.sublabel, 17, PARTY_COLORS.cream));
    } else {
      container.add(partyText(scene, 0, FACE_OFFSET_Y, opts.label, size));
    }
  }

  const zone = scene.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
  zone.on("pointerdown", () => {
    squash(scene, container);
    const delay = opts.delayMs ?? 0;
    if (delay > 0) scene.time.delayedCall(delay, opts.onPress);
    else opts.onPress();
    pressFeedback();
  });

  return {
    container,
    zone,
    rect: { x: cx - w / 2, y: cy - h / 2, w, h },
    setColor: (color) => face.setFrameName(`btn_${color}`),
  };
}

/** Light pop sound and a short buzz; each respects its own off switch. */
export function pressFeedback(): void {
  soundEngine.unlock();
  soundEngine.sfx("pop");
  haptics.tap();
}

export function squash(scene: Phaser.Scene, target: Phaser.GameObjects.Container): void {
  scene.tweens.killTweensOf(target);
  scene.tweens.chain({
    targets: target,
    tweens: [
      { scaleX: 1.05, scaleY: 0.9, duration: 80, ease: "Sine.easeOut" },
      { scaleX: 1, scaleY: 1, duration: 320, ease: "Back.easeOut", easeParams: [1.4] },
    ],
  });
}

/**
 * Menus pop and wobble in with one soft overshoot. Only scale and angle move, so taps work
 * from the first frame.
 */
export function popIn(scene: Phaser.Scene, target: Phaser.GameObjects.Components.Transform, delayMs = 0): void {
  const baseX = target.scaleX;
  const baseY = target.scaleY;
  target.setScale(baseX * 0.7, baseY * 0.7);
  target.angle = delayMs % 2 === 0 ? -3 : 3;
  scene.tweens.add({ targets: target, scaleX: baseX, scaleY: baseY, duration: 420, delay: delayMs, ease: "Back.easeOut", easeParams: [1.5] });
  scene.tweens.add({ targets: target, angle: 0, duration: 520, delay: delayMs, ease: "Back.easeOut", easeParams: [1.2] });
}

/** Slow up-and-down float for idle motion; moving whole pixels keeps pixel art from shimmering. */
export function float(scene: Phaser.Scene, target: Phaser.GameObjects.Components.Transform, rise: number, durationMs: number, delayMs = 0): void {
  scene.tweens.add({ targets: target, y: target.y - rise, duration: durationMs, delay: delayMs, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
}

const BURST_KEY = "__partyBurst";

/** A burst of sparkles and puffs, from one reusable emitter per scene. */
export function burst(scene: Phaser.Scene, x: number, y: number, count = 14): void {
  const data = scene.data;
  let emitter = data.get(BURST_KEY) as Phaser.GameObjects.Particles.ParticleEmitter | undefined;
  if (!emitter || !emitter.active) {
    emitter = scene.add.particles(0, 0, PARTY_ATLAS, {
      frame: ["sparkle", "sparkle", "puff"],
      speed: { min: 90, max: 240 },
      angle: { min: 200, max: 340 },
      gravityY: 260,
      lifespan: { min: 600, max: 950 },
      scale: { start: PARTY_PX, end: 1 },
      alpha: { start: 1, end: 0, ease: "Sine.easeIn" },
      rotate: { min: -90, max: 90 },
      emitting: false,
    });
    emitter.setDepth(90);
    data.set(BURST_KEY, emitter);
  }
  emitter.explode(count, x, y);
}

export const FADE_MS = 200;

/** Quick fade out, then the next scene fades in; ignores repeat calls while a fade is running. */
export function goToScene(scene: Phaser.Scene, key: string, data?: object): void {
  const cam = scene.cameras.main;
  if (scene.data.get("__leaving")) return;
  scene.data.set("__leaving", true);
  const next = scene.scene.get(key);
  next.events.once(Phaser.Scenes.Events.CREATE, () => next.cameras.main.fadeIn(FADE_MS, 27, 16, 53));
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
  cam.fadeOut(FADE_MS, 27, 16, 53);
}

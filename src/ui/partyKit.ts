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
 * Nine-slice built from nine plain images, so it draws the same with the WebGL and Canvas
 * renderers (Phaser's NineSlice object is WebGL only). Sizes are in game pixels.
 */
export class PixelNine extends Phaser.GameObjects.Container {
  private parts: Phaser.GameObjects.Image[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private frameName: string,
    private boxW: number,
    private boxH: number,
    private slice: { left: number; right: number; top: number; bottom: number },
    private centred: boolean,
  ) {
    super(scene, x, y);
    for (let i = 0; i < 9; i += 1) this.parts.push(scene.add.image(0, 0, PARTY_ATLAS).setOrigin(0));
    this.add(this.parts);
    this.setScale(PARTY_PX);
    this.layout();
    scene.add.existing(this);
  }

  setFrameName(frameName: string): this {
    this.frameName = frameName;
    this.layout();
    return this;
  }

  private layout(): void {
    const texture = this.scene.textures.get(PARTY_ATLAS);
    const base = texture.get(this.frameName);
    const { left: l, right: r, top: t, bottom: b } = this.slice;
    const fw = base.width;
    const fh = base.height;
    // Whole art pixels only, so the slices meet without seams.
    const W = Math.round(this.boxW / PARTY_PX);
    const H = Math.round(this.boxH / PARTY_PX);
    const cols = [
      { sx: 0, sw: l, dx: 0, dw: l },
      { sx: l, sw: fw - l - r, dx: l, dw: W - l - r },
      { sx: fw - r, sw: r, dx: W - r, dw: r },
    ];
    const rows = [
      { sy: 0, sh: t, dy: 0, dh: t },
      { sy: t, sh: fh - t - b, dy: t, dh: H - t - b },
      { sy: fh - b, sh: b, dy: H - b, dh: b },
    ];
    const ox = this.centred ? -W / 2 : 0;
    const oy = this.centred ? -H / 2 : 0;
    rows.forEach((row, j) =>
      cols.forEach((col, i) => {
        const key = `${this.frameName}#${i}${j}`;
        if (!texture.has(key)) texture.add(key, base.sourceIndex, base.cutX + col.sx, base.cutY + row.sy, col.sw, row.sh);
        const part = this.parts[j * 3 + i];
        if (!part) return;
        part.setFrame(key).setPosition(ox + col.dx, oy + row.dy).setScale(col.dw / col.sw, row.dh / row.sh);
      }),
    );
  }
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
      { scaleX: 1.08, scaleY: 0.84, duration: 60, ease: "Quad.easeOut" },
      { scaleX: 1, scaleY: 1, duration: 280, ease: "Back.easeOut", easeParams: [3] },
    ],
  });
}

/** Menus pop and wobble in. Only scale and angle move, so taps work from the first frame. */
export function popIn(scene: Phaser.Scene, target: Phaser.GameObjects.Components.Transform, delayMs = 0): void {
  const baseX = target.scaleX;
  const baseY = target.scaleY;
  target.setScale(baseX * 0.4, baseY * 0.4);
  target.angle = delayMs % 2 === 0 ? -6 : 6;
  scene.tweens.add({ targets: target, scaleX: baseX, scaleY: baseY, duration: 360, delay: delayMs, ease: "Back.easeOut", easeParams: [2.6] });
  scene.tweens.add({ targets: target, angle: 0, duration: 620, delay: delayMs, ease: "Elastic.easeOut", easeParams: [1.2, 0.35] });
}

const BURST_KEY = "__partyBurst";

/** A burst of sparkles and puffs, from one reusable emitter per scene. */
export function burst(scene: Phaser.Scene, x: number, y: number, count = 14): void {
  const data = scene.data;
  let emitter = data.get(BURST_KEY) as Phaser.GameObjects.Particles.ParticleEmitter | undefined;
  if (!emitter || !emitter.active) {
    emitter = scene.add.particles(0, 0, PARTY_ATLAS, {
      frame: ["sparkle", "sparkle", "puff"],
      speed: { min: 140, max: 360 },
      angle: { min: 200, max: 340 },
      gravityY: 520,
      lifespan: { min: 420, max: 700 },
      scale: { start: PARTY_PX, end: 0 },
      rotate: { min: -90, max: 90 },
      emitting: false,
    });
    emitter.setDepth(90);
    data.set(BURST_KEY, emitter);
  }
  emitter.explode(count, x, y);
}

/** Quick fade to the next scene; ignores repeat calls while a fade is running. */
export function goToScene(scene: Phaser.Scene, key: string, data?: object): void {
  const cam = scene.cameras.main;
  if (scene.data.get("__leaving")) return;
  scene.data.set("__leaving", true);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(key, data));
  cam.fadeOut(140, 27, 16, 53);
}

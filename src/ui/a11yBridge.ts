import { GAME_HEIGHT, GAME_WIDTH, TOUCH_BUTTONS } from "./layout";
import { runtime } from "../game/runtime";

interface Anchor {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const TITLE_NEW_VOYAGE: Anchor = { id: "new-voyage", label: "NEW VOYAGE", x: 640, y: 245, w: 420, h: 70 };

export function installA11yBridge(): void {
  const root = document.createElement("div");
  root.id = "galewake-a11y";
  root.setAttribute("aria-hidden", "false");
  Object.assign(root.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    zIndex: "5",
  });
  document.body.appendChild(root);

  const tick = () => {
    syncAnchors(root);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function syncAnchors(root: HTMLElement): void {
  const canvas = document.querySelector("canvas");
  if (!canvas) {
    root.replaceChildren();
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const scene = runtime.sceneKey;
  const anchors: Anchor[] = [];
  if (scene === "title" && runtime.overlay === "none") {
    const summary = runtime.continueSummary;
    anchors.push({
      ...TITLE_NEW_VOYAGE,
      y: summary ? 315 : 245,
    });
  }
  if (scene === "sea" && runtime.overlay === "none") {
    anchors.push(
      { id: "cannon", label: "CANNON", x: TOUCH_BUTTONS.attack.x, y: TOUCH_BUTTONS.attack.y, w: 92, h: 92 },
      { id: "dash", label: "DASH", x: TOUCH_BUTTONS.dash.x, y: TOUCH_BUTTONS.dash.y, w: 72, h: 72 },
    );
    if (runtime.inspection.interactTarget) {
      anchors.push({
        id: "dock",
        label: "DOCK",
        x: TOUCH_BUTTONS.interact.x,
        y: TOUCH_BUTTONS.interact.y,
        w: 92,
        h: 92,
      });
    }
  }

  const next = anchors.map((anchor) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `a11y-${anchor.id}`;
    button.textContent = anchor.label;
    button.setAttribute("aria-label", anchor.label);
    const left = rect.left + ((anchor.x - anchor.w / 2) / GAME_WIDTH) * rect.width;
    const top = rect.top + ((anchor.y - anchor.h / 2) / GAME_HEIGHT) * rect.height;
    Object.assign(button.style, {
      position: "fixed",
      left: `${left}px`,
      top: `${top}px`,
      width: `${(anchor.w / GAME_WIDTH) * rect.width}px`,
      height: `${(anchor.h / GAME_HEIGHT) * rect.height}px`,
      opacity: "0",
      pointerEvents: "none",
      border: "0",
      padding: "0",
      margin: "0",
    });
    return button;
  });
  root.replaceChildren(...next);
}

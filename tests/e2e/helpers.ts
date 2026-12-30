import { expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export const ARTIFACTS = "/opt/cursor/artifacts";
export const KEYBINDS = /\b(WASD|SHIFT|SPACE|TAB|Press E|\[E\]|L or Q)\b/i;

export const ISLANDS = [
  { id: "lantern-quay", name: "Lantern Quay", boss: "harbor-reeve", choiceId: "lq-rebuild" },
  { id: "cinder-shoals", name: "Cinder Shoals", boss: "kiln-colossus", choiceId: "cs-kilnworkers" },
  { id: "bellmarket", name: "Bellmarket", boss: "bellwarden", choiceId: "bm-tariff" },
  { id: "glassreef", name: "Glassreef", boss: "glass-tide-maw", choiceId: "gr-divers" },
  { id: "mirelight-mangrove", name: "Mirelight Mangrove", boss: "mire-cantor", choiceId: "mm-villagers" },
  { id: "iron-spire", name: "Iron Spire", boss: "admiral-veyra", choiceId: "is-garrison" },
] as const;

export const TOUCH = {
  joystick: { x: 128, y: 592 },
  attack: { x: 1174, y: 590 },
  dash: { x: 1062, y: 622 },
  echo: { x: 1048, y: 492 },
  interact: { x: 1148, y: 428 },
  swap: { x: 968, y: 500 },
  log: { x: 980, y: 43 },
  build: { x: 1053, y: 43 },
} as const;

export type Inspection = NonNullable<Window["__GALEWAKE_DEBUG__"]>;

export async function shot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: true });
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  return errors;
}

export async function canvasPoint(page: Page, gameX: number, gameY: number): Promise<{ x: number; y: number }> {
  const box = await page.locator("canvas").boundingBox();
  if (!box) throw new Error("canvas missing");
  return {
    x: box.x + (gameX / 1280) * box.width,
    y: box.y + (gameY / 720) * box.height,
  };
}

export async function tapGame(page: Page, gameX: number, gameY: number): Promise<void> {
  const point = await canvasPoint(page, gameX, gameY);
  await page.touchscreen.tap(point.x, point.y);
}

export async function dragJoystick(page: Page, dx: number, dy: number, holdMs = 280): Promise<void> {
  const start = await canvasPoint(page, TOUCH.joystick.x, TOUCH.joystick.y);
  const end = await canvasPoint(page, TOUCH.joystick.x + dx, TOUCH.joystick.y + dy);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.waitForTimeout(holdMs);
}

export interface HeldTouch {
  move: (gameDx: number, gameDy: number, steps?: number) => Promise<void>;
  end: () => Promise<void>;
}

export async function beginTouchDrag(
  page: Page,
  gameX: number,
  gameY: number,
): Promise<HeldTouch> {
  const start = await canvasPoint(page, gameX, gameY);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: start.x, y: start.y, id: 1 }],
  });
  let current = { ...start };
  return {
    async move(gameDx: number, gameDy: number, steps = 8) {
      const end = await canvasPoint(page, gameX + gameDx, gameY + gameDy);
      for (let i = 1; i <= steps; i += 1) {
        current = {
          x: start.x + ((end.x - start.x) * i) / steps,
          y: start.y + ((end.y - start.y) * i) / steps,
        };
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: current.x, y: current.y, id: 1 }],
        });
        await page.waitForTimeout(24);
      }
    },
    async end() {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.waitForTimeout(280);
    },
  };
}

export async function releasePointer(page: Page): Promise<void> {
  await page.mouse.up();
  await page.waitForTimeout(80);
}

type LoopWindow = Window & {
  __galewakeGame?: { events: { once: (event: string, fn: () => void) => void } };
};

/** Resolve after the game has run one more update, so state reflects input already sent. */
export async function nextFrame(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const game = (window as LoopWindow).__galewakeGame;
        if (!game) return resolve();
        game.events.once("poststep", () => resolve());
        setTimeout(resolve, 2000);
      }),
  );
}

export async function debug(page: Page): Promise<Inspection> {
  await nextFrame(page);
  const value = await page.evaluate(() => window.__GALEWAKE_DEBUG__);
  if (!value) throw new Error("debug inspection missing");
  return value;
}

export async function waitForScene(page: Page, scene: string): Promise<void> {
  await page.waitForFunction(
    (expected) => window.__galewake?.ready === true && window.__galewake.scene === expected,
    scene,
    { timeout: 15_000 },
  );
}

export async function waitForOverlay(page: Page, overlay: string): Promise<void> {
  await page.waitForFunction((expected) => window.__galewake?.overlay === expected, overlay, { timeout: 15_000 });
}

export async function bootTitle(page: Page): Promise<void> {
  await page.goto("/");
  await waitForScene(page, "title");
  await page.waitForTimeout(180);
}

export async function startVoyage(page: Page): Promise<void> {
  await bootTitle(page);
  await page.evaluate(() => window.__galewake?.newVoyage());
  await waitForScene(page, "sea");
  await page.waitForTimeout(200);
}

export async function dockIsland(page: Page, islandId: string): Promise<void> {
  await page.evaluate((id) => {
    window.__galewake?.teleportNear(id as never);
  }, islandId);
  await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.interactTarget));
  await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
  await waitForScene(page, "island");
  await page.waitForTimeout(160);
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export async function auditScreen(page: Page, errors: string[], label: string): Promise<Inspection> {
  await page.waitForTimeout(80);
  const state = await debug(page);
  expect(errors, `${label} console/page errors: ${errors.join(" | ")}`).toEqual([]);
  expect(state.missingTextures, `${label} missing textures`).toEqual([]);
  expect(state.fontSizes.length, `${label} has visible text`).toBeGreaterThan(0);
  expect(Math.min(...state.fontSizes), `${label} min font`).toBeGreaterThanOrEqual(13);
  expect(state.fontSizes.every((size) => size >= 16), `${label} body fonts >= 16: ${state.fontSizes.join(",")}`).toBe(true);
  const joined = state.texts.join("\n");
  expect(joined, `${label} keyboard prompts`).not.toMatch(KEYBINDS);

  if (state.overlay === "none" && (state.scene === "sea" || state.scene === "island" || state.scene === "boss")) {
    expect(state.hudTop, `${label} safe-area top`).toBeGreaterThanOrEqual(12);
    for (const rect of state.ui) {
      expect(rect.x, `${label} ${rect.id} left`).toBeGreaterThanOrEqual(8);
      expect(rect.y, `${label} ${rect.id} top`).toBeGreaterThanOrEqual(12);
      expect(rect.x + rect.w, `${label} ${rect.id} right`).toBeLessThanOrEqual(1272);
      expect(rect.y + rect.h, `${label} ${rect.id} bottom`).toBeLessThanOrEqual(708);
    }
    for (let i = 0; i < state.ui.length; i += 1) {
      for (let j = i + 1; j < state.ui.length; j += 1) {
        const a = state.ui[i]!;
        const b = state.ui[j]!;
        expect(rectsOverlap(a, b), `${label} overlap ${a.id}/${b.id}`).toBe(false);
      }
    }
  }
  return state;
}

export async function closeOverlayByTap(page: Page, x: number, y: number): Promise<void> {
  await tapGame(page, x, y);
  await waitForOverlay(page, "none");
}

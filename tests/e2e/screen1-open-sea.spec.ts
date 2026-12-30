import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { MAX_FRAME_DT_MS } from "../../src/input/movement";
import { SEA_MAX_SPEED } from "../../src/input/stickMath";
import {
  ARTIFACTS,
  type Inspection,
  TOUCH,
  auditScreen,
  beginTouchDrag,
  collectErrors,
  debug,
  startVoyage,
} from "./helpers";

test.use({ video: "on" });

interface Centroid {
  x: number;
  y: number;
  count: number;
}

function knobCentroid(pngPath: string, box: { x: number; y: number; width: number; height: number }): Centroid {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  const x0 = Math.max(0, Math.floor(box.x + (48 / 1280) * box.width));
  const y0 = Math.max(0, Math.floor(box.y + (500 / 720) * box.height));
  const x1 = Math.min(png.width - 1, Math.ceil(box.x + (230 / 1280) * box.width));
  const y1 = Math.min(png.height - 1, Math.ceil(box.y + (700 / 720) * box.height));
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (png.width * y + x) << 2;
      const r = png.data[i] ?? 0;
      const g = png.data[i + 1] ?? 0;
      const b = png.data[i + 2] ?? 0;
      const brightKnob = r > 220 && g > 200 && b > 150 && b < 215 && r - b > 20;
      if (brightKnob) {
        sx += x;
        sy += y;
        count += 1;
      }
    }
  }
  if (count < 40) {
    throw new Error(`joystick knob pixels missing in ${pngPath}: ${count}`);
  }
  return { x: sx / count, y: sy / count, count };
}

function brightFogRatio(
  pngPath: string,
  box: { x: number; y: number; width: number; height: number },
): number {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  const x0 = Math.max(0, Math.floor(box.x + (980 / 1280) * box.width));
  const y0 = Math.max(0, Math.floor(box.y + (160 / 720) * box.height));
  const x1 = Math.min(png.width - 1, Math.ceil(box.x + (1220 / 1280) * box.width));
  const y1 = Math.min(png.height - 1, Math.ceil(box.y + (360 / 720) * box.height));
  let bright = 0;
  let total = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (png.width * y + x) << 2;
      const r = png.data[i] ?? 0;
      const g = png.data[i + 1] ?? 0;
      const b = png.data[i + 2] ?? 0;
      total += 1;
      if (r > 190 && g > 200 && b > 210) bright += 1;
    }
  }
  return total === 0 ? 1 : bright / total;
}

function openWaterRatio(
  pngPath: string,
  box: { x: number; y: number; width: number; height: number },
): number {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  const x0 = Math.max(0, Math.floor(box.x + (980 / 1280) * box.width));
  const y0 = Math.max(0, Math.floor(box.y + (160 / 720) * box.height));
  const x1 = Math.min(png.width - 1, Math.ceil(box.x + (1220 / 1280) * box.width));
  const y1 = Math.min(png.height - 1, Math.ceil(box.y + (360 / 720) * box.height));
  let water = 0;
  let total = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (png.width * y + x) << 2;
      const r = png.data[i] ?? 0;
      const g = png.data[i + 1] ?? 0;
      const b = png.data[i + 2] ?? 0;
      total += 1;
      if (g > 70 && b > 90 && g > r + 28 && b > r + 36) water += 1;
    }
  }
  return total === 0 ? 1 : water / total;
}

const COMPASS = { x: 74, y: 74 };

function needleTip(
  pngPath: string,
  box: { x: number; y: number; width: number; height: number },
): { x: number; y: number; count: number } {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  const cx = box.x + (COMPASS.x / 1280) * box.width;
  const cy = box.y + (COMPASS.y / 720) * box.height;
  const radius = (36 / 1280) * box.width;
  let tipX = cx;
  let tipY = cy;
  let best = -1;
  let count = 0;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(png.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(png.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > radius * radius) continue;
      const i = (png.width * y + x) << 2;
      const r = png.data[i] ?? 0;
      const g = png.data[i + 1] ?? 0;
      const b = png.data[i + 2] ?? 0;
      const goldNeedle = Math.abs(r - 245) <= 8 && Math.abs(g - 200) <= 10 && Math.abs(b - 66) <= 12;
      if (!goldNeedle) continue;
      count += 1;
      const dist = dx * dx + dy * dy;
      if (dist > best) {
        best = dist;
        tipX = x;
        tipY = y;
      }
    }
  }
  if (count < 12) {
    throw new Error(`compass needle pixels missing in ${pngPath}: ${count}`);
  }
  return { x: tipX - cx, y: tipY - cy, count };
}

async function waitForNeedle(page: import("@playwright/test").Page, bearingRad: number): Promise<void> {
  await page.waitForFunction(
    (expected) => {
      const needle = window.__GALEWAKE_DEBUG__?.compassNeedleRad;
      if (needle === undefined) return false;
      let delta = needle - expected;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      return Math.abs(delta) < 0.08;
    },
    bearingRad,
    { timeout: 15_000 },
  );
}

test.describe("screen 1 open sea", () => {
  test("compass needle tip points at N, E, S, and W", async ({ page }, testInfo) => {
    await startVoyage(page);
    const canvas = await page.locator("canvas").boundingBox();
    if (!canvas) throw new Error("canvas missing");

    const quay = { x: 1180, y: 4920 };
    const cases = [
      { name: "N", ship: { x: quay.x, y: quay.y + 220 }, bearing: -Math.PI / 2 },
      { name: "E", ship: { x: quay.x - 220, y: quay.y }, bearing: 0 },
      { name: "S", ship: { x: quay.x, y: quay.y - 220 }, bearing: Math.PI / 2 },
      { name: "W", ship: { x: quay.x + 220, y: quay.y }, bearing: Math.PI },
    ] as const;

    for (const sample of cases) {
      await page.evaluate(({ x, y }) => window.__galewake?.placeAt(x, y), sample.ship);
      await waitForNeedle(page, sample.bearing);
      await page.waitForTimeout(80);
      const shotPath = testInfo.outputPath(`screen1-compass-${sample.name}.png`);
      await page.screenshot({ path: shotPath, fullPage: true });
      const tip = needleTip(shotPath, canvas);
      if (sample.name === "N") {
        expect(tip.y, "north tip must point up toward N").toBeLessThan(-8);
        expect(Math.abs(tip.x), "north tip must stay near the vertical axis").toBeLessThan(Math.abs(tip.y));
      } else if (sample.name === "E") {
        expect(tip.x, "east tip must point right").toBeGreaterThan(8);
        expect(Math.abs(tip.y), "east tip must stay near the horizontal axis").toBeLessThan(Math.abs(tip.x));
      } else if (sample.name === "S") {
        expect(tip.y, "south tip must point down").toBeGreaterThan(8);
        expect(Math.abs(tip.x), "south tip must stay near the vertical axis").toBeLessThan(Math.abs(tip.y));
      } else {
        expect(tip.x, "west tip must point left").toBeLessThan(-8);
        expect(Math.abs(tip.y), "west tip must stay near the horizontal axis").toBeLessThan(Math.abs(tip.x));
      }
    }
  });

  test("real touch moves the joystick knob, calms the ship, and shows a clear objective", async ({
    page,
  }, testInfo) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.waitForTimeout(250);

    const canvas = await page.locator("canvas").boundingBox();
    if (!canvas) throw new Error("canvas missing");

    fs.mkdirSync(ARTIFACTS, { recursive: true });
    const idlePath = testInfo.outputPath("screen1-sea-idle.png");
    await page.screenshot({ path: idlePath, fullPage: true });
    expect(brightFogRatio(idlePath, canvas), "unexplored sea mist must stay dark navy, not bright white tiles").toBeLessThan(0.08);
    expect(openWaterRatio(idlePath, canvas), "unexplored sea mist must shroud the water instead of leaving open teal gaps").toBeLessThan(0.18);
    const idleKnob = knobCentroid(idlePath, canvas);

    const opening = await debug(page);
    expect(opening.texts.join("\n")).toMatch(/OBJECTIVE: Sail .+ to Lantern Quay/);
    expect(opening.texts.join("\n")).not.toMatch(/\bTRD\b|\bDNG\b|\bRLC\b/);
    expect(opening.objectiveBanner ?? "").toMatch(/Lantern Quay/);

    const hold = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await hold.move(45, 25, 10);

    const heldPath = testInfo.outputPath("screen1-sea-joystick-held.png");
    await page.screenshot({ path: heldPath, fullPage: true });
    const heldKnob = knobCentroid(heldPath, canvas);
    expect(heldKnob.x - idleKnob.x, "joystick knob pixels must shift right while the finger is held").toBeGreaterThanOrEqual(15);

    const samples: Array<{ x: number; y: number; headingGuess: number; needle: number }> = [];
    let [prev, prevAt] = await framePose(page);
    for (let i = 0; i < 20; i += 1) {
      await page.waitForTimeout(32);
      const [now, nowAt] = await framePose(page);
      samples.push({
        x: now.ship.x,
        y: now.ship.y,
        headingGuess: Math.atan2(now.ship.y - prev.ship.y, now.ship.x - prev.ship.x),
        needle: now.compassNeedleRad ?? 0,
      });
      const step = Math.hypot(now.ship.x - prev.ship.x, now.ship.y - prev.ship.y);
      // No jumps: never further than top speed allows in the real time between the two
      // updates (plus one capped frame for Phaser's delta smoothing), whatever the frame rate.
      const allowed = SEA_MAX_SPEED * ((nowAt - prevAt + MAX_FRAME_DT_MS) / 1000);
      expect(step, `frame ${i} ship step`).toBeLessThan(allowed);
      // The banner retargets to the nearest island as the ship sails; a swing then is expected.
      if (i > 0 && now.objectiveBanner === prev.objectiveBanner) {
        const needleDelta = Math.abs(wrapAngle((now.compassNeedleRad ?? 0) - (prev.compassNeedleRad ?? 0)));
        // 0.15 rad per 32 ms sample wait, scaled to the real time between samples.
        expect(needleDelta, `frame ${i} compass jitter`).toBeLessThanOrEqual(0.15 * Math.max(1, (nowAt - prevAt) / 32));
      }
      prev = now;
      prevAt = nowAt;
    }

    const first = samples[0]!;
    const last = samples[samples.length - 1]!;
    expect(last.x - first.x).toBeGreaterThan(4);
    expect(Math.hypot(last.x - first.x, last.y - first.y)).toBeGreaterThan(6);

    let maxTurn = 0;
    for (let i = 2; i < samples.length; i += 1) {
      const a = samples[i - 1]!;
      const b = samples[i]!;
      if (Math.hypot(b.x - a.x, b.y - a.y) < 0.4) continue;
      maxTurn = Math.max(maxTurn, Math.abs(wrapAngle(b.headingGuess - a.headingGuess)));
    }
    expect(maxTurn, "ship heading should not snap wildly").toBeLessThan(0.55);

    await hold.end();
    await page.waitForTimeout(120);
    const releasedPath = testInfo.outputPath("screen1-sea-joystick-released.png");
    await page.screenshot({ path: releasedPath, fullPage: true });
    const releasedKnob = knobCentroid(releasedPath, canvas);
    expect(Math.hypot(releasedKnob.x - idleKnob.x, releasedKnob.y - idleKnob.y)).toBeLessThanOrEqual(4);

    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.texts ?? []).some((text) => text.includes("DOCK")));
    const dock = await debug(page);
    expect(dock.texts.join("\n")).toMatch(/Lantern Quay ahead — tap DOCK to land/);
    expect(dock.interactTarget).toBe("lantern-quay");
    const dockPath = testInfo.outputPath("screen1-sea-dock-ready.png");
    await page.screenshot({ path: dockPath, fullPage: true });
    await auditScreen(page, errors, "screen1-sea");

    await testInfo.attach("screen1-sea-idle", { path: idlePath, contentType: "image/png" });
    await testInfo.attach("screen1-sea-joystick-held", { path: heldPath, contentType: "image/png" });

    const video = page.video();
    await page.close();
    if (testInfo.project.name === "mobile-20-9") {
      fs.copyFileSync(idlePath, path.join(ARTIFACTS, "screen1-sea-idle.png"));
      fs.copyFileSync(heldPath, path.join(ARTIFACTS, "screen1-sea-joystick-held.png"));
      fs.copyFileSync(dockPath, path.join(ARTIFACTS, "screen1-sea-dock-ready.png"));
      if (video) {
        const recorded = await video.path();
        fs.copyFileSync(recorded, path.join(ARTIFACTS, "screen1-sea-touch-demo.webm"));
      }
    }
  });
});

function wrapAngle(value: number): number {
  let next = value;
  while (next > Math.PI) next -= Math.PI * 2;
  while (next < -Math.PI) next += Math.PI * 2;
  return next;
}

/** Inspection and page clock taken in the same game update. */
async function framePose(page: Page): Promise<[Inspection, number]> {
  return page.evaluate(
    () =>
      new Promise<[Inspection, number]>((resolve) => {
        const game = (window as unknown as { __galewakeGame: { events: { once: (e: string, fn: () => void) => void } } })
          .__galewakeGame;
        game.events.once("poststep", () => resolve([structuredClone(window.__GALEWAKE_DEBUG__!), performance.now()]));
      }),
  );
}

import { expect, test, type Page } from "@playwright/test";
import { MAX_FRAME_DT_MS } from "../../src/input/movement";
import { FOOT_WALK_SPEED, SEA_MAX_SPEED } from "../../src/input/stickMath";
import {
  TOUCH,
  beginTouchDrag,
  collectErrors,
  debug,
  startVoyage,
  tapGame,
  waitForScene,
} from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

const LQ = getIslandLayout("lantern-quay");

test.describe("faster movement and locked echo", () => {
  test("full-stick sail and walk cover a screen in the requested windows, and Tempest stays locked", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await trackClock(page);
    const start = await debug(page);
    expect(start.texts.join("\n")).toMatch(/ECHO: LOCKED/);
    expect(start.texts.join("\n")).not.toMatch(/TEMPEST BLADE/);

    // Arm the timer before touching: under load a Playwright call can take seconds to arrive.
    // It waits for full stick, lets the ship reach top speed, then times 1.4 s of updates.
    const sailSpan = await startSpan(page, 500, 1400);
    const sailDrag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await sailDrag.move(80, 0, 8);
    const [sailFrom, sailTo] = await sailSpan();
    expectRealTimeSpeed(
      Math.hypot(sailTo.ship.x - sailFrom.ship.x, sailTo.ship.y - sailFrom.ship.y),
      sailFrom,
      sailTo,
      SEA_MAX_SPEED,
      "sail",
    );
    await sailDrag.end();

    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.interactTarget));
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "island");
    await page.waitForTimeout(180);
    const landed = await debug(page);
    expect(landed.texts.join("\n")).toMatch(/ECHO: LOCKED/);

    // Walk east along the main road, which runs clear for over a screen and a half.
    await page.evaluate((y) => window.__galewake?.placeAt(280, y), LQ.paths[0]!.y + LQ.paths[0]!.h / 2);
    await page.waitForTimeout(80);
    // Walking eases in over about 0.2 s, so time it once the captain is at full stride.
    const walkSpan = await startSpan(page, 300, 1400);
    const walkDrag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await walkDrag.move(80, 0, 8);
    const [walkFrom, walkTo] = await walkSpan();
    expectRealTimeSpeed(walkTo.player.x - walkFrom.player.x, walkFrom, walkTo, FOOT_WALK_SPEED, "walk");
    await walkDrag.end();
    expect(errors).toEqual([]);
  });

  test("game time keeps pace with real time after boot", async ({ page }) => {
    await startVoyage(page);
    // Phaser's default panic cool-down feeds 16.7 ms steps for 120 frames whatever the
    // real frame time is, which ran slow devices in slow motion after every launch.
    await trackClock(page);
    const from = await timedPose(page);
    await page.waitForTimeout(3000);
    const to = await timedPose(page);
    // The bug gave about 0.2 at 14 fps. Phaser's 10-frame smoothing lags when the frame
    // rate drifts, and it still swaps a frame over 500 ms (a hitch) for an older value,
    // which a loaded CI machine sometimes hits, so allow slack instead of demanding 1.
    expect((to.phaser - from.phaser) / (to.raw - from.raw)).toBeGreaterThan(0.7);
    expect((to.phaser - from.phaser) / (to.raw - from.raw)).toBeLessThan(1.3);
    // And the setting that caused it stays off.
    expect(await page.evaluate(() => (window as unknown as { __galewakeGame: { loop: { panicMax: number } } }).__galewakeGame.loop.panicMax)).toBe(0);
  });
});

type ClockWindow = Window & {
  __galewakeGame: {
    loop: { delta: number; rawDelta: number };
    events: { on: (e: string, fn: () => void) => void; once: (e: string, fn: () => void) => void };
  };
  __clock?: { phaser: number; applied: number; raw: number; frames: number };
};

/**
 * Sum, per game update, the real frame time, the time Phaser handed the scenes, and the
 * time movement actually used after the MAX_FRAME_DT_MS hitch cap.
 */
async function trackClock(page: Page): Promise<void> {
  await page.evaluate((cap) => {
    const w = window as unknown as ClockWindow;
    const clock = { phaser: 0, applied: 0, raw: 0, frames: 0 };
    w.__clock = clock;
    w.__galewakeGame.events.on("step", () => {
      clock.phaser += w.__galewakeGame.loop.delta;
      clock.applied += Math.min(cap, w.__galewakeGame.loop.delta);
      clock.raw += w.__galewakeGame.loop.rawDelta;
      clock.frames += 1;
    });
  }, MAX_FRAME_DT_MS);
}

type TimedPose = {
  ship: { x: number; y: number };
  player: { x: number; y: number };
  phaser: number;
  applied: number;
  raw: number;
  frames: number;
};

/** Pose and clocks captured in the same game update, so the timing has no read lag. */
async function timedPose(page: Page): Promise<TimedPose> {
  return (await (await startSpan(page, 0, 0, false))())[0];
}

/**
 * Arm a timer inside the page: wait for full stick (touch moves can land late on a slow
 * machine), skip `settleMs` of game time, then capture poses `spanMs` of game time apart.
 * Timing in the page keeps Playwright round-trips, which take seconds under load, out of
 * the measurement. Returns a function that waits for the result.
 */
async function startSpan(page: Page, settleMs: number, spanMs: number, needStick = true): Promise<() => Promise<[TimedPose, TimedPose]>> {
  await page.evaluate(
    ({ settleMs, spanMs, needStick }) => {
      const w = window as unknown as ClockWindow & { __span?: Promise<[TimedPose, TimedPose]> };
      w.__span = new Promise<[TimedPose, TimedPose]>((resolve) => {
        const snap = (): TimedPose => ({
          ship: { ...window.__GALEWAKE_DEBUG__!.ship },
          player: { ...window.__GALEWAKE_DEBUG__!.player },
          ...w.__clock!,
        });
        let settleFrom: number | null = null;
        let from: TimedPose | null = null;
        const next = () => w.__galewakeGame.events.once("poststep", onFrame);
        const onFrame = () => {
          const stick = window.__GALEWAKE_DEBUG__!.joystick;
          const clock = w.__clock!;
          if (settleFrom === null) {
            if (needStick && !(stick.active && Math.hypot(stick.dx, stick.dy) >= 31)) return next();
            settleFrom = clock.applied;
          }
          if (from === null) {
            if (clock.applied - settleFrom < settleMs) return next();
            from = snap();
          }
          if (clock.applied - from.applied < spanMs) return next();
          resolve([from, snap()]);
        };
        next();
      });
    },
    { settleMs, spanMs, needStick },
  );
  return () =>
    page.evaluate(() => (window as unknown as { __span: Promise<[TimedPose, TimedPose]> }).__span);
}

function expectRealTimeSpeed(dist: number, from: TimedPose, to: TimedPose, topSpeed: number, label: string): void {
  const applied = (to.applied - from.applied) / 1000;
  const real = (to.raw - from.raw) / 1000;
  const frameMs = (to.raw - from.raw) / Math.max(1, to.frames - from.frames);
  // Movement uses every millisecond it is given.
  expect(dist / applied, `${label} speed per game second at ${frameMs.toFixed(0)} ms frames`).toBeGreaterThan(topSpeed * 0.9);
  expect(dist / applied, `${label} speed per game second`).toBeLessThan(topSpeed * 1.05);
  // And it is given real time when frames sit well under the 100 ms hitch cap. Near the
  // cap, frames that run over it are trimmed on purpose, so only the line above applies.
  if (frameMs < MAX_FRAME_DT_MS * 0.6) {
    expect(applied / real, `${label} game time vs real time at ${frameMs.toFixed(0)} ms frames`).toBeGreaterThan(0.9);
  }
}

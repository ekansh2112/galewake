import { expect, test, type Page } from "@playwright/test";
import { FOOT_WALK_SPEED, SEA_MAX_SPEED } from "../../src/input/stickMath";
import {
  TOUCH,
  beginTouchDrag,
  collectErrors,
  debug,
  nextFrame,
  startVoyage,
  tapGame,
  waitForScene,
} from "./helpers";

test.describe("faster movement and locked echo", () => {
  test("full-stick sail and walk cover a screen in the requested windows, and Tempest stays locked", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    const start = await debug(page);
    expect(start.texts.join("\n")).toMatch(/ECHO: LOCKED/);
    expect(start.texts.join("\n")).not.toMatch(/TEMPEST BLADE/);

    const sailDrag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await sailDrag.move(80, 0, 8);
    await page.waitForTimeout(500);
    const sailFrom = await timedPose(page);
    await page.waitForTimeout(1400);
    const sailTo = await timedPose(page);
    const sailSpeed = Math.hypot(sailTo.ship.x - sailFrom.ship.x, sailTo.ship.y - sailFrom.ship.y) / sailTo.since(sailFrom);
    // Real seconds, not game frames: a slow device must still sail near SEA_MAX_SPEED.
    expect(sailSpeed).toBeGreaterThan(SEA_MAX_SPEED * 0.75);
    expect(sailSpeed).toBeLessThan(SEA_MAX_SPEED * 1.05);
    await sailDrag.end();

    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.interactTarget));
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "island");
    await page.waitForTimeout(180);
    const landed = await debug(page);
    expect(landed.texts.join("\n")).toMatch(/ECHO: LOCKED/);

    await page.evaluate(() => window.__galewake?.placeAt(280, 468));
    await page.waitForTimeout(80);
    const walkDrag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await walkDrag.move(80, 0, 8);
    const walkFrom = await timedPose(page);
    await page.waitForTimeout(700);
    const walkTo = await timedPose(page);
    const walkSpeed = (walkTo.player.x - walkFrom.player.x) / walkTo.since(walkFrom);
    expect(walkSpeed).toBeGreaterThan(FOOT_WALK_SPEED * 0.75);
    expect(walkSpeed).toBeLessThan(FOOT_WALK_SPEED * 1.05);
    await walkDrag.end();
    expect(errors).toEqual([]);
  });

  test("game time keeps pace with real time after boot", async ({ page }) => {
    await startVoyage(page);
    // Phaser's default panic cool-down feeds 16.7 ms steps for 120 frames whatever the
    // real frame time is, which ran slow devices in slow motion after every launch.
    const ratio = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const game = (window as unknown as {
            __galewakeGame: { loop: { delta: number; rawDelta: number }; events: { on: (e: string, fn: () => void) => void; off: (e: string, fn: () => void) => void } };
          }).__galewakeGame;
          let frames = 0;
          let smoothed = 0;
          let raw = 0;
          const onStep = () => {
            frames += 1;
            smoothed += game.loop.delta;
            raw += game.loop.rawDelta;
            if (frames >= 30) {
              game.events.off("step", onStep);
              resolve(smoothed / raw);
            }
          };
          game.events.on("step", onStep);
        }),
    );
    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(1.1);
  });
});

async function timedPose(page: Page) {
  await nextFrame(page);
  const pose = await page.evaluate(() => ({
    at: performance.now(),
    ship: window.__GALEWAKE_DEBUG__!.ship,
    player: window.__GALEWAKE_DEBUG__!.player,
  }));
  return { ...pose, since: (earlier: { at: number }) => (pose.at - earlier.at) / 1000 };
}

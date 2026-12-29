import { expect, test } from "@playwright/test";
import {
  TOUCH,
  beginTouchDrag,
  collectErrors,
  debug,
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
    await page.waitForTimeout(1400);
    const sailed = await debug(page);
    const sailDist = Math.hypot(sailed.ship.x - start.ship.x, sailed.ship.y - start.ship.y);
    expect(sailDist).toBeGreaterThan(80);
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
    const walkStart = await debug(page);
    const walkDrag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await walkDrag.move(80, 0, 8);
    await page.waitForTimeout(700);
    const walked = await debug(page);
    expect(walked.player.x - walkStart.player.x).toBeGreaterThan(140);
    await walkDrag.end();
    expect(errors).toEqual([]);
  });
});

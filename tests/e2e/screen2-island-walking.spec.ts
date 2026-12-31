import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { PNG } from "pngjs";
import {
  TOUCH,
  auditScreen,
  beginTouchDrag,
  collectErrors,
  debug,
  shot,
  startVoyage,
  tapGame,
  waitForOverlay,
  waitForScene,
} from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

const LQ = getIslandLayout("lantern-quay");

test.use({ video: "on" });

function pixelAt(
  pngPath: string,
  box: { x: number; y: number; width: number; height: number },
  gameX: number,
  gameY: number,
): { r: number; g: number; b: number } {
  const png = PNG.sync.read(fs.readFileSync(pngPath));
  const x = Math.max(0, Math.min(png.width - 1, Math.round(box.x + (gameX / 1280) * box.width)));
  const y = Math.max(0, Math.min(png.height - 1, Math.round(box.y + (gameY / 720) * box.height)));
  const i = (png.width * y + x) << 2;
  return { r: png.data[i] ?? 0, g: png.data[i + 1] ?? 0, b: png.data[i + 2] ?? 0 };
}

function isWater(color: { r: number; g: number; b: number }): boolean {
  return color.b > color.r + 20 && color.b > 90 && color.g > 70;
}

test.describe("screen 2 island walking", () => {
  test("docks, walks, talks, and sets sail on Lantern Quay", async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.interactTarget));
    const dockPrompt = await debug(page);
    expect(dockPrompt.texts.join("\n")).toMatch(/DOCK/);
    await shot(page, "screen2-dock-prompt.png");
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "island");
    await page.waitForTimeout(220);

    const landed = await debug(page);
    expect(landed.player.x).toBeGreaterThan(200);
    expect(landed.ship.x).toBeLessThan(landed.water[0]?.w ?? 0);
    expect(landed.ship.x + 42).toBeLessThan(160);
    await auditScreen(page, errors, "island-idle");
    await shot(page, "screen2-island-idle.png");

    const box = await page.locator("canvas").boundingBox();
    if (!box) throw new Error("canvas missing");
    const idlePath = testInfo.outputPath("screen2-island-idle.png");
    await page.screenshot({ path: idlePath, fullPage: true });
    const waterSample = pixelAt(idlePath, box, 48, 520);
    const shoreSample = pixelAt(idlePath, box, 280, 500);
    expect(isWater(waterSample), `ship water pixel ${JSON.stringify(waterSample)}`).toBe(true);
    expect(isWater(shoreSample), `land pixel looked like water ${JSON.stringify(shoreSample)}`).toBe(false);

    const start = { ...landed.player };
    const drag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await drag.move(46, 18, 10);
    await page.waitForTimeout(420);
    const walking = await debug(page);
    expect(walking.joystick.active).toBe(true);
    expect(walking.joystick.knobX - walking.joystick.baseX).toBeGreaterThan(10);
    expect(walking.player.x - start.x).toBeGreaterThan(18);
    await shot(page, "screen2-joystick-walk.png");
    await drag.end();
    await page.waitForFunction(() => {
      const joystick = window.__GALEWAKE_DEBUG__?.joystick;
      if (!joystick || joystick.active) return false;
      return Math.hypot(joystick.knobX - joystick.baseX, joystick.knobY - joystick.baseY) < 4;
    }, undefined, { timeout: 4000 });
    const released = await debug(page);
    expect(released.joystick.active).toBe(false);
    expect(Math.hypot(released.joystick.knobX - released.joystick.baseX, released.joystick.knobY - released.joystick.baseY)).toBeLessThan(4);

    await page.evaluate(() => window.__galewake?.placeAt(980, 1000));
    await page.waitForTimeout(500);
    const followed = await debug(page);
    expect(followed.camera?.x ?? 0).toBeGreaterThan(40);

    await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [LQ.npc.x, LQ.npc.y - 26]);
    await page.waitForTimeout(120);
    expect((await debug(page)).interactTarget ?? "").toMatch(/TALK/);
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForOverlay(page, "dialogue");
    const dialogue = await debug(page);
    expect(dialogue.texts.join("\n")).toMatch(/DOCKMOTHER SERA/);
    expect(dialogue.texts.join("\n")).toMatch(/CLOSE/);
    expect(dialogue.texts.join("\n")).toMatch(/timber|Armada|quay/i);
    await auditScreen(page, errors, "dialogue");
    await shot(page, "screen2-npc-dialogue.png");
    await tapGame(page, 1056, 434);
    await waitForOverlay(page, "none");
    expect((await debug(page)).overlay).toBe("none");
    expect((await page.evaluate(() => window.__galewake?.scene))).toBe("island");

    const afterTalk = await debug(page);
    expect(afterTalk.heat).toBe(0);
    const pierWalk = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    await pierWalk.move(-56, -8, 10);
    await page.waitForTimeout(1600);
    await pierWalk.end();
    const afterPierWalk = await debug(page);
    expect(afterPierWalk.heat).toBe(0);
    expect(afterPierWalk.hp).toBe(afterTalk.hp);
    expect(afterPierWalk.overlay).toBe("none");
    expect(afterPierWalk.player.x).toBeLessThan(afterTalk.player.x - 80);

    await page.evaluate((y) => window.__galewake?.placeAt(250, y), LQ.pier.y + LQ.pier.h / 2);
    await page.waitForTimeout(120);
    expect((await debug(page)).interactTarget ?? "").toMatch(/SET SAIL/);
    expect((await debug(page)).texts.join("\n")).toMatch(/SET SAIL/);
    await shot(page, "screen2-set-sail.png");
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "sea");
    expect(await page.evaluate(() => window.__galewake?.scene)).toBe("sea");
    await auditScreen(page, errors, "undocked");
  });
});

import { expect, test } from "@playwright/test";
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

test.describe("screen 3 island combat", () => {
  test("attacks while walking, raises Heat, retries defeat, and claims Lantern Quay", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.interactTarget));
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "island");
    await page.waitForTimeout(220);

    const idle = await debug(page);
    expect(idle.guardsAlive).toBeGreaterThan(0);
    expect(idle.echoSockets).toEqual([null, null]);
    expect(idle.texts.join("\n")).toMatch(/ECHO: LOCKED/);
    expect(idle.texts.join("\n")).toMatch(/\bLOCK\b/);
    expect(idle.texts.join("\n")).not.toMatch(/TEMPEST BLADE/);
    await auditScreen(page, errors, "island-combat-idle");

    const drag = await beginTouchDrag(page, TOUCH.joystick.x, TOUCH.joystick.y);
    const canvas = await page.locator("canvas").boundingBox();
    if (!canvas) throw new Error("canvas missing");
    await drag.move(18, 0, 4);
    // The guard patrols in real time while each Playwright call can take a second on CI,
    // so step back beside it before each swing and allow a few swings to connect.
    let swung = await debug(page);
    for (let attempt = 0; attempt < 4 && swung.lastDamage <= 0; attempt += 1) {
      await page.evaluate(() => window.__galewake?.placeNearGuard());
      await page.touchscreen.tap(
        canvas.x + (TOUCH.attack.x / 1280) * canvas.width,
        canvas.y + (TOUCH.attack.y / 720) * canvas.height,
      );
      await page.waitForTimeout(80);
      swung = await debug(page);
      if (swung.lastDamage <= 0) await page.waitForTimeout(450);
    }
    expect(swung.joystick.active).toBe(true);
    expect(swung.lastDamage).toBeGreaterThan(0);
    expect(swung.heat).toBeGreaterThan(idle.heat);
    await shot(page, "screen3-combat-hit.png");
    await drag.end();

    await tapGame(page, TOUCH.dash.x, TOUCH.dash.y);
    await page.waitForTimeout(80);
    expect((await debug(page)).invulnerable).toBe(true);

    await page.evaluate(() => window.__galewake?.fireEcho());
    await page.waitForTimeout(80);
    expect((await debug(page)).echoCooldown).toBe(0);
    expect((await debug(page)).echoSockets).toEqual([null, null]);

    await page.evaluate(() => window.__galewake?.setHeat(2));
    await page.waitForTimeout(200);
    const heated = await debug(page);
    expect(heated.heat).toBe(2);
    expect(heated.guardsAlive).toBeGreaterThan(idle.guardsAlive);
    await shot(page, "screen3-heat-patrol.png");

    await page.evaluate(() => window.__galewake?.downPlayer());
    await waitForOverlay(page, "defeat");
    const defeat = await debug(page);
    expect(defeat.texts.join("\n")).toMatch(/DEFEATED/);
    expect(defeat.texts.join("\n")).toMatch(/RETRY/);
    await tapGame(page, 640, 436);
    await waitForOverlay(page, "none");
    await waitForScene(page, "island");
    expect((await debug(page)).hp).toBeGreaterThan(0);
    await auditScreen(page, errors, "island-retry");

    // The boss door is behind the gate; this tour hands over the three Wake Sigils.
    await page.evaluate(() => window.__galewake?.grantSigils());
    await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [LQ.bossDoor.x, LQ.bossDoor.y + 50]);
    await page.waitForTimeout(120);
    expect((await debug(page)).interactTarget ?? "").toMatch(/BOSS/);
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "boss");
    await page.waitForTimeout(220);
    await page.waitForFunction(() => window.__galewake?.bossTelegraph() === true, undefined, { timeout: 20000 });
    await shot(page, "screen3-boss-fight.png");
    const boss = await debug(page);
    expect(boss.texts.join("\n")).toMatch(/HARBOR REEVE/);
    expect(boss.bossHp).toBeGreaterThan(0);
    await auditScreen(page, errors, "boss-fight");

    // The boss keeps moving through its patterns, so step beside it before each swing.
    const hpBefore = (await debug(page)).bossHp;
    let bossHpNow = hpBefore;
    for (let attempt = 0; attempt < 4 && bossHpNow >= hpBefore; attempt += 1) {
      await page.evaluate(() => window.__galewake?.placeNearBoss());
      await tapGame(page, TOUCH.attack.x, TOUCH.attack.y);
      await page.waitForTimeout(120);
      bossHpNow = (await debug(page)).bossHp;
      if (bossHpNow >= hpBefore) await page.waitForTimeout(450);
    }
    expect(bossHpNow).toBeLessThan(hpBefore);

    const maxHp = await page.evaluate(() => window.__galewake?.snapshot().bosses["harbor-reeve"]?.maxHp ?? 180);
    await page.evaluate((hp) => window.__galewake?.setBossHp(Math.floor(hp * 0.5)), maxHp);
    await page.waitForTimeout(80);
    expect((await debug(page)).bossPhase).toBeGreaterThanOrEqual(1);

    await page.evaluate(() => window.__galewake?.setBossHp(0));
    await waitForOverlay(page, "claimed");
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.texts ?? []).join("\n").includes("ISLAND CLAIMED"));
    const claimed = await debug(page);
    expect(claimed.texts.join("\n")).toMatch(/ISLAND CLAIMED/);
    expect(claimed.texts.join("\n")).toMatch(/TEMPEST BLADE|ECHO ART UNLOCKED/);
    expect(claimed.claimedCount).toBeGreaterThan(0);
    expect(claimed.echoSockets[0]).toBe("tempest-blade");
    await shot(page, "screen3-island-claimed.png");
    await tapGame(page, 640, 568);
    await waitForScene(page, "sea");
    const unlocked = await debug(page);
    expect(unlocked.texts.join("\n")).toMatch(/ECHO: TEMPEST BLADE/);
    expect(unlocked.texts.join("\n")).toMatch(/TEMPEST/);
    await auditScreen(page, errors, "claimed-exit");
  });
});

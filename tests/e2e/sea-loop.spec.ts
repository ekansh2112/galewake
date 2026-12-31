import { expect, test } from "@playwright/test";
import { SEA_MAX_SPEED } from "../../src/input/stickMath";
import {
  TOUCH,
  auditScreen,
  collectErrors,
  debug,
  dragJoystick,
  nextFrame,
  releasePointer,
  shot,
  startVoyage,
  tapGame,
  waitForOverlay,
  waitForScene,
} from "./helpers";

test.describe("open sea navigation and combat", () => {
  test("joystick steers in eight directions, fog clears, and speed stays bounded", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    const start = await debug(page);
    const fogBefore = start.fogRevealed;

    const directions = [
      { dx: 40, dy: 0 },
      { dx: -40, dy: 0 },
      { dx: 0, dy: 40 },
      { dx: 0, dy: -40 },
      { dx: 32, dy: 32 },
      { dx: -32, dy: 32 },
      { dx: 32, dy: -32 },
      { dx: -32, dy: -32 },
    ];

    for (const dir of directions) {
      const before = await debug(page);
      const beforeAt = await page.evaluate(() => performance.now());
      await dragJoystick(page, dir.dx, dir.dy, 260);
      const mid = await debug(page);
      const elapsed = ((await page.evaluate(() => performance.now())) - beforeAt) / 1000;
      expect(mid.joystick.active).toBe(true);
      expect(Math.hypot(mid.joystick.dx, mid.joystick.dy)).toBeGreaterThan(10);
      const moved = Math.hypot(mid.ship.x - before.ship.x, mid.ship.y - before.ship.y);
      expect(moved).toBeGreaterThan(4);
      // Bounded by top speed over the real time the drag took (calls are slow on CI).
      expect(moved).toBeLessThan(SEA_MAX_SPEED * (elapsed + 0.2));
      await releasePointer(page);
    }

    const after = await debug(page);
    expect(after.fogRevealed).toBeGreaterThanOrEqual(fogBefore);
    expect(after.joystick.active).toBe(false);
    await shot(page, "galewake-mobile-sea-drag.png");
    await auditScreen(page, errors, "sea-nav");
  });

  test("rumor bottle updates the log and windglass, then combat systems work", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    const beforeBottle = await debug(page);
    await page.evaluate(() => window.__galewake?.teleportToBottle());
    await page.waitForFunction((count) => (window.__GALEWAKE_DEBUG__?.rumors.length ?? 0) > count, beforeBottle.rumors.length);
    const afterBottle = await debug(page);
    expect(afterBottle.rumors.length).toBeGreaterThan(beforeBottle.rumors.length);
    expect(afterBottle.windglass).toBeTruthy();

    await tapGame(page, TOUCH.log.x, TOUCH.log.y);
    await waitForOverlay(page, "log");
    const log = await debug(page);
    expect(log.texts.join("\n")).not.toMatch(/No confirmed rumors yet/);
    await tapGame(page, 640, 626);
    await waitForOverlay(page, "none");

    const locked = await debug(page);
    expect(locked.echoSockets).toEqual([null, null]);
    expect(locked.texts.join("\n")).toMatch(/ECHO: LOCKED/);
    expect(locked.texts.join("\n")).toMatch(/\bLOCK\b/);
    expect(locked.texts.join("\n")).not.toMatch(/TEMPEST BLADE/);
    await page.evaluate(() => window.__galewake?.unlockEcho("tempest-blade"));
    const chargeBefore = (await debug(page)).echoCharge;
    expect(chargeBefore).toBeGreaterThan(0);
    await tapGame(page, TOUCH.echo.x, TOUCH.echo.y);
    await page.waitForTimeout(80);
    const afterEcho = await debug(page);
    expect(afterEcho.echoCharge).toBeLessThan(chargeBefore);
    await tapGame(page, TOUCH.echo.x, TOUCH.echo.y);
    await page.waitForTimeout(60);
    expect((await debug(page)).echoCharge).toBe(afterEcho.echoCharge);

    await page.evaluate(() => window.__galewake?.placeAt(3200, 3200));
    await tapGame(page, TOUCH.dash.x, TOUCH.dash.y);
    await page.waitForTimeout(40);
    const dashed = await debug(page);
    expect(dashed.dashReady).toBe(false);
    expect(dashed.invulnerable).toBe(true);
    // The dash gives a short i-frame window. Check its length on the game clock: at real
    // speed a patrol shot can land and grant fresh i-frames before a slow CI poll looks.
    expect(dashed.invulnerableUntil - dashed.nowMs).toBeLessThanOrEqual(340);
    await page.waitForFunction(
      (until) => (window.__GALEWAKE_DEBUG__?.nowMs ?? 0) >= until,
      dashed.invulnerableUntil,
      { timeout: 4000 },
    );

    await page.evaluate(() => window.__galewake?.placeForBroadside());
    const patrolBefore = await debug(page);
    expect(patrolBefore.patrolHp).toBeGreaterThan(0);
    for (let i = 0; i < 12; i += 1) {
      if ((await debug(page)).overlay === "defeat") {
        await tapGame(page, 640, 436);
        await waitForOverlay(page, "none");
      }
      await page.evaluate(() => {
        window.__galewake?.grantInvulnerability(1200);
        window.__galewake?.placeForBroadside();
        window.__galewake?.fireCannon();
      });
      await page.waitForTimeout(480);
      const now = await debug(page);
      const inner = await page.evaluate(() => {
        const sc = (window as any).__galewakeGame.scene.getScene("sea");
        return JSON.stringify({ ship: [Math.round(sc.ship.x), Math.round(sc.ship.y)], cd: sc.cannonCd, shots: sc.shots.length, q: sc.queuedCannon, ov: (window as any).__galewake?.overlay, p: sc.patrols.slice(0, 4).map((p: any) => [Math.round(p.x), Math.round(p.y), Math.round(p.hp), p.state]) });
      });
      console.log(`broadside ${i}: patrolHp ${now.patrolHp} gold ${now.gold} heat ${now.heat} overlay ${now.overlay} ${inner}`);
      // Heat now rises on the first hit and the fleet can grow with it, so wait for the sinking (gold).
      if (now.gold > patrolBefore.gold) break;
    }
    const afterFight = await debug(page);
    expect(afterFight.gold).toBeGreaterThan(patrolBefore.gold);
    expect(afterFight.heat).toBeGreaterThan(patrolBefore.heat);

    for (let heat = afterFight.heat; heat < 3; heat += 1) {
      await page.evaluate(() => window.__galewake?.placeForBroadside());
      await page.evaluate(() => window.__galewake?.defeatNearestPatrol());
      // The kill is resolved on the next update; a fixed wait can miss it at low fps.
      await nextFrame(page);
    }
    const maxHeat = await debug(page);
    expect(maxHeat.heat).toBe(3);
    expect(maxHeat.texts.join("\n")).toMatch(/HEAT/);
    await auditScreen(page, errors, "sea-combat");
  });

  test("a patrol shipwreck holds the sea still and SAIL AGAIN respawns at the safe dock", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.setHeat(3));
    for (let i = 0; i < 60 && (await debug(page)).overlay !== "defeat"; i += 1) {
      await page.evaluate(() => window.__galewake?.placeNearPatrol());
      await page.waitForTimeout(400);
    }
    const wrecked = await debug(page);
    expect(wrecked.overlay).toBe("defeat");
    // Nothing fires behind the panel, so the wreck is not salvaged (and charged) again.
    await page.waitForTimeout(1500);
    const waited = await debug(page);
    expect(waited.overlay).toBe("defeat");
    expect(waited.gold).toBe(wrecked.gold);
    expect(waited.hp).toBe(wrecked.hp);

    await tapGame(page, 640, 436);
    await waitForOverlay(page, "none");
    await nextFrame(page);
    await nextFrame(page);
    const sailed = await debug(page);
    // Lantern Quay, the only claimed dock on a new voyage, is at (1180, 4920).
    expect(Math.hypot(sailed.ship.x - 1180, sailed.ship.y - 4920)).toBeLessThan(2);
    expect(sailed.invulnerable).toBe(true);
    expect(errors).toEqual([]);
  });

  test("sailing up to an island shows DOCK and tapping it enters the island", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.teleportNear("lantern-quay"));
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.texts ?? []).some((text) => text.includes("DOCK")));
    const near = await debug(page);
    expect(near.interactTarget).toBe("lantern-quay");
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "island");
    await auditScreen(page, errors, "dock-enter");
  });
});

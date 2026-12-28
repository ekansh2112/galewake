import { expect, test } from "@playwright/test";
import {
  ISLANDS,
  TOUCH,
  auditScreen,
  collectErrors,
  debug,
  dockIsland,
  dragJoystick,
  releasePointer,
  shot,
  startVoyage,
  tapGame,
  waitForOverlay,
  waitForScene,
} from "./helpers";

test.describe("all six boss arenas", () => {
  for (const island of ISLANDS) {
    test(`${island.boss} supports touch combat, phases, and a clean exit`, async ({ page }) => {
      const errors = collectErrors(page);
      await startVoyage(page);
      await dockIsland(page, island.id);
      await page.evaluate(() => window.__galewake?.enterBoss());
      await waitForScene(page, "boss");
      await page.waitForTimeout(220);

      const start = await debug(page);
      await dragJoystick(page, 36, -20, 280);
      const dragged = await debug(page);
      expect(dragged.joystick.active).toBe(true);
      expect(Math.hypot(dragged.player.x - start.player.x, dragged.player.y - start.player.y)).toBeGreaterThan(6);
      await releasePointer(page);

      await page.evaluate(() => window.__galewake?.placeNearBoss());
      await tapGame(page, TOUCH.attack.x, TOUCH.attack.y);
      await tapGame(page, TOUCH.dash.x, TOUCH.dash.y);
      await tapGame(page, TOUCH.echo.x, TOUCH.echo.y);
      await page.waitForTimeout(180);
      const combat = await debug(page);
      const dist = Math.hypot(combat.player.x - (combat.boss?.x ?? 0), combat.player.y - (combat.boss?.y ?? 0));
      expect(dist).toBeGreaterThanOrEqual(70);
      expect(combat.bossHp).toBeLessThan(start.bossHp);

      await page.waitForFunction(() => window.__galewake?.bossTelegraph() === true, undefined, { timeout: 20000 });
      const maxHp = await page.evaluate(() => {
        const snap = window.__galewake?.snapshot();
        const boss = Object.values(snap?.bosses ?? {}).find((entry) => !entry.defeated);
        return boss?.maxHp ?? 0;
      });
      await page.evaluate((hp) => window.__galewake?.setBossHp(Math.floor(hp * 0.5)), maxHp);
      await page.waitForTimeout(80);
      expect((await debug(page)).bossPhase).toBeGreaterThanOrEqual(1);
      expect((await debug(page)).texts.join("\n")).toMatch(/PHASE/);

      await page.evaluate(() => window.__galewake?.setBossHp(0));
      if (island.id === "iron-spire") {
        await waitForOverlay(page, "ending");
        const ending = await debug(page);
        expect(ending.ending).toBeTruthy();
        expect(ending.texts.join("\n")).toMatch(/NEW VOYAGE|RETURN TO TITLE/);
      } else {
        await waitForOverlay(page, "claimed");
        const claimed = await debug(page);
        expect(claimed.claimedCount).toBeGreaterThan(0);
        expect(claimed.bossDefeated).toBe(true);
        await tapGame(page, 640, 568);
        await waitForScene(page, "sea");
      }
      if (island.id === "lantern-quay") {
        await shot(page, "galewake-mobile-boss.png");
      }
      await auditScreen(page, errors, `boss-exit:${island.boss}`);
    });
  }
});

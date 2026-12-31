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
import { getIslandLayout } from "../../src/core/islandLayout";

function inRect(x: number, y: number, rect: { x: number; y: number; w: number; h: number }): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

test.describe("all six handcrafted islands", () => {
  for (const island of ISLANDS) {
    test(`${island.name} spawn, ship, walk, loot, talk, fight, and sail`, async ({ page }) => {
      const errors = collectErrors(page);
      await startVoyage(page);
      await dockIsland(page, island.id);
      // Guards act in real time while each Playwright step can take a second or more on
      // CI. This tour checks layout, loot, talk and the player's own hits, not survival.
      await page.evaluate(() => window.__galewake?.grantInvulnerability(120_000));

      const map = getIslandLayout(island.id);
      const layout = await debug(page);
      expect(layout.player.x).toBeGreaterThan(200);
      expect(layout.colliders.some((rect) => inRect(layout.player.x, layout.player.y, rect))).toBe(false);
      expect(layout.water[0]).toBeTruthy();
      expect(layout.ship.x + 42).toBeLessThan((layout.water[0]?.w ?? 0) + 8);
      expect(layout.ship.x).toBeLessThan(layout.water[0]?.w ?? 0);

      const startX = layout.player.x;
      await dragJoystick(page, 40, 0, 320);
      const moved = await debug(page);
      expect(moved.joystick.active).toBe(true);
      expect(moved.player.x - startX).toBeGreaterThan(8);
      await releasePointer(page);

      // Walking north into a house is blocked.
      const house = map.houses[0]!;
      const below = { x: house.x + 96, y: house.y + 192 + 40 };
      await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [below.x, below.y]);
      await dragJoystick(page, 0, -40, 420);
      const blocked = await debug(page);
      expect(blocked.player.y).toBeGreaterThan(house.y + 192);
      await releasePointer(page);

      await page.evaluate((y) => window.__galewake?.placeAt(230, y), map.spawn.y);
      await dragJoystick(page, -40, 0, 360);
      const shore = await debug(page);
      expect(shore.player.x).toBeGreaterThan(196);
      await releasePointer(page);

      const goldBeforeLoot = (await debug(page)).gold;
      const chestsBefore = (await debug(page)).chestsRemaining;
      const chest = map.chests[0]!;
      await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [chest.x, chest.y]);
      await page.waitForTimeout(80);
      await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
      await page.waitForTimeout(80);
      const looted = await debug(page);
      expect(looted.gold).toBeGreaterThan(goldBeforeLoot);
      expect(looted.chestsRemaining).toBe(chestsBefore - 1);

      await page.evaluate(() => window.__galewake?.grantGold(80));
      await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [map.npc.x, map.npc.y - 26]);
      await page.waitForTimeout(80);
      await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
      await waitForOverlay(page, "dialogue");
      await auditScreen(page, errors, `talk:${island.id}`);
      await tapGame(page, 405, 615);
      await waitForOverlay(page, "none");
      const choice = await page.evaluate(() => window.__galewake?.snapshot().choices ?? []);
      expect(choice.some((entry) => entry.choiceId === island.choiceId)).toBe(true);

      const guardsBefore = (await debug(page)).guardsAlive;
      const goldBeforeFight = (await debug(page)).gold;
      expect(guardsBefore).toBeGreaterThan(0);
      await page.evaluate(() => window.__galewake?.healFull());
      await page.evaluate(() => window.__galewake?.placeNearGuard());
      await page.waitForTimeout(80);
      for (let i = 0; i < 16; i += 1) {
        await page.evaluate(() => {
          window.__galewake?.healFull();
          window.__galewake?.grantInvulnerability(1500);
          window.__galewake?.placeNearGuard();
        });
        await tapGame(page, TOUCH.attack.x, TOUCH.attack.y);
        await tapGame(page, TOUCH.dash.x, TOUCH.dash.y);
        await page.waitForTimeout(300);
        const now = await debug(page);
        if (now.guardsAlive < guardsBefore || now.gold > goldBeforeFight || now.lastDamage > 0) break;
      }
      // Guards now act in real time while each Playwright step can take a second on CI,
      // so keep the captain topped up through the last swing and the walk to the pier.
      await page.evaluate(() => {
        window.__galewake?.healFull();
        window.__galewake?.grantInvulnerability(6000);
        window.__galewake?.placeNearGuard();
      });
      await tapGame(page, TOUCH.attack.x, TOUCH.attack.y);
      await tapGame(page, TOUCH.echo.x, TOUCH.echo.y);
      const fought = await debug(page);
      expect(fought.overlay).toBe("none");
      expect(fought.lastDamage).toBeGreaterThan(0);

      await page.evaluate((y) => window.__galewake?.placeAt(250, y), map.pier.y + map.pier.h / 2);
      await page.waitForTimeout(80);
      expect((await debug(page)).interactTarget ?? "").toMatch(/SET SAIL/);
      await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
      await waitForScene(page, "sea");
      await page.waitForTimeout(250);
      expect((await page.evaluate(() => window.__galewake?.scene))).toBe("sea");
      if (island.id === "lantern-quay") {
        await shot(page, "galewake-mobile-lantern-quay.png");
      }
      await auditScreen(page, errors, `sail:${island.id}`);
    });
  }
});

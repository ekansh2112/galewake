import { expect, test, type Page } from "@playwright/test";
import { auditScreen, bootTitle, collectErrors, debug, tapGame, waitForScene } from "./helpers";

// Buzzes the game sent; headless browsers have no vibration motor to observe.
const pulses = async (page: Page) => (await debug(page)).hapticPulses;

function rect(state: Awaited<ReturnType<typeof debug>>, id: string) {
  const found = state.ui.find((r) => r.id === id);
  if (!found) throw new Error(`menu has no ${id} button: ${state.ui.map((r) => r.id).join(",")}`);
  return found;
}

test.describe("party main menu", () => {
  test("lays out the party buttons, font and toggles readably", async ({ page }) => {
    const errors = collectErrors(page);
    await bootTitle(page);
    const state = await auditScreen(page, errors, "party title");

    expect(await page.evaluate(() => document.fonts.check(`700 30px "Pixelify Sans"`))).toBe(true);
    expect(state.texts.join("\n")).toMatch(/GALEWAKE/);
    expect(Math.max(...state.fontSizes)).toBeGreaterThanOrEqual(64);

    const ids = state.ui.map((r) => r.id).sort();
    expect(ids).toEqual(["how-to-play", "music", "new-voyage", "sfx", "vibration"]);
    // Centres unchanged from the old menu, which taps and Maestro flows rely on.
    const newVoyage = rect(state, "new-voyage");
    expect(newVoyage.x + newVoyage.w / 2).toBe(640);
    expect(newVoyage.y + newVoyage.h / 2).toBe(245);
    const how = rect(state, "how-to-play");
    expect(how.y + how.h / 2).toBe(323);

    for (const r of state.ui) {
      expect(r.w, `${r.id} touch width`).toBeGreaterThanOrEqual(64);
      expect(r.h, `${r.id} touch height`).toBeGreaterThanOrEqual(56);
      expect(r.x).toBeGreaterThanOrEqual(8);
      expect(r.y).toBeGreaterThanOrEqual(12);
      expect(r.x + r.w).toBeLessThanOrEqual(1272);
      expect(r.y + r.h).toBeLessThanOrEqual(708);
    }
    for (let i = 0; i < state.ui.length; i += 1) {
      for (let j = i + 1; j < state.ui.length; j += 1) {
        const a = state.ui[i]!;
        const b = state.ui[j]!;
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
      }
    }
  });

  test("a press squashes the button, buzzes briefly and starts the voyage", async ({ page }) => {
    await bootTitle(page);
    await tapGame(page, 640, 245);
    const tweening = await page.evaluate(() => {
      const game = (window as unknown as { __galewakeGame?: import("phaser").Game }).__galewakeGame;
      const scene = game?.scene.getScene("title");
      if (!scene) return -1;
      const button = scene.children.list.find(
        (c) => c.type === "Container" && (c as import("phaser").GameObjects.Container).x === 640 && (c as import("phaser").GameObjects.Container).y === 245,
      );
      return button ? scene.tweens.getTweensOf(button).length : -2;
    });
    expect(tweening, "NEW VOYAGE squash tween").toBeGreaterThan(0);
    await waitForScene(page, "sea");
    expect(await pulses(page)).toBe(1);
  });

  test("vibration can be turned off, stays off after reload, and silences presses", async ({ page }) => {
    await bootTitle(page);
    expect((await debug(page)).hapticsMuted).toBe(false);
    const toggle = rect(await debug(page), "vibration");

    await tapGame(page, toggle.x + toggle.w / 2, toggle.y + toggle.h / 2);
    await expect.poll(async () => (await debug(page)).hapticsMuted).toBe(true);
    expect(await pulses(page)).toBe(0);

    await page.reload();
    await waitForScene(page, "title");
    expect((await debug(page)).hapticsMuted).toBe(true);
    await tapGame(page, 640, 323);
    await page.waitForFunction(() => window.__galewake?.overlay === "howto");
    expect(await pulses(page)).toBe(0);
    await tapGame(page, 640, 628);
    await page.waitForFunction(() => window.__galewake?.overlay === "none");

    await tapGame(page, toggle.x + toggle.w / 2, toggle.y + toggle.h / 2);
    await expect.poll(async () => (await debug(page)).hapticsMuted).toBe(false);
    expect(await pulses(page)).toBe(1);
  });

  test("sound toggle mutes the press pop and persists", async ({ page }) => {
    await bootTitle(page);
    const before = (await debug(page)).sfxMuted;
    const sfx = rect(await debug(page), "sfx");
    await tapGame(page, sfx.x + sfx.w / 2, sfx.y + sfx.h / 2);
    await expect.poll(async () => (await debug(page)).sfxMuted).toBe(!before);
    await page.reload();
    await waitForScene(page, "title");
    expect((await debug(page)).sfxMuted).toBe(!before);
  });
});

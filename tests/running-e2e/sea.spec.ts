import { expect, test, type Page } from "@playwright/test";
import type { Voyage } from "../../src/running/core/voyage.ts";

interface Hook { voyage: Voyage; fps: number; skip(seconds: number): void }
const read = <T>(page: Page, pick: (r: Hook) => T): Promise<T> =>
  page.evaluate(`(${pick.toString()})(window.__running)`) as Promise<T>;

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto("/running-dark.html");
  await page.waitForSelector("html[data-ready]");
});
test.afterEach(() => expect(errors).toEqual([]));

test("the ship sails its line by itself, loads, and docks", async ({ page }) => {
  const a = await read(page, (r) => r.voyage.ticks);
  await page.waitForTimeout(1500);
  const b = await read(page, (r) => r.voyage.ticks);
  // Ten ticks a second, whatever the frame rate.
  expect(b - a).toBeGreaterThan(11);
  expect(b - a).toBeLessThan(21);
  for (let i = 0; i < 40 && (await read(page, (r) => r.voyage.loaded)) === 0; i += 1) await page.evaluate("window.__running.skip(1)");
  await expect(page.locator("#labels")).toContainText("Loading");
  await page.evaluate("window.__running.skip(60)");
  await expect(page.locator("#say")).toHaveText("Docked at Belmar.");
  expect(await read(page, (r) => r.voyage.photos)).toBe(0);
});

test("the signal button works, and a dark ship near port is noticed", async ({ page }) => {
  const signal = page.locator("#signal");
  await expect(signal).toContainText("Signal on");
  await signal.click();
  await expect(signal).toContainText("Signal off");
  await expect(page.locator("#dark")).toHaveClass("on");
  await expect(page.locator("#say")).toHaveText("Port radar sees a ship with no signal.");
  await signal.click();
  await expect(signal).toContainText("Signal on");
});

test("a ghost broadcasts in your place, then has to recharge", async ({ page }) => {
  await page.locator("#look-1").click();
  await page.evaluate("window.__running.skip(3)");
  await page.locator("#ghost").click();
  await expect(page.locator("#signal")).toContainText("your ghost is broadcasting");
  await expect(page.locator("#ghost")).toBeDisabled();
  await expect(page.locator("#labels")).toContainText("“You”");
});

test("every look runs, fits the screen and keeps its controls on it", async ({ page }) => {
  for (let i = 0; i < 4; i += 1) {
    await page.locator(`#look-${i}`).click();
    await page.waitForTimeout(400);
    const size = page.viewportSize()!;
    for (const id of ["#signal", "#sat", "#heat", "#mini", `#look-${i}`]) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
    }
  }
  expect(await page.evaluate("document.documentElement.scrollWidth - innerWidth")).toBe(0);
});

test("turning the phone keeps the same voyage going", async ({ page }) => {
  await page.evaluate("window.__running.skip(5)");
  const before = await read(page, (r) => r.voyage.ticks);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  await page.waitForTimeout(500);
  expect(await read(page, (r) => r.voyage.ticks)).toBeGreaterThan(before);
  const box = (await page.locator("#sea canvas").boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(size.height);
  expect(box.height).toBeGreaterThanOrEqual(size.width);
});

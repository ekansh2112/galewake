import { expect, test, type Page } from "@playwright/test";
import type { Game } from "../../src/running/game.ts";

declare global {
  interface Window { __running: Game }
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto("/running-dark.html");
  await page.waitForSelector("html[data-ready]");
});
test.afterEach(() => expect(errors).toEqual([]));

/** Runs the night on with a careful crew on the signal, until something needs the player. */
const sailOn = (page: Page, seconds = 90): Promise<string> =>
  page.evaluate((limit) => {
    const game = window.__running;
    for (let i = 0; i < limit * 10; i += 1) {
      if (game.mode !== "sea") return game.mode;
      if (game.paused) return "boarded";
      if (game.trip.slow) return "orders";
      const { v } = game.trip;
      const next = v.route[Math.min(v.leg + 1, v.route.length - 1)]!;
      const laneAt = 770 + Math.sin(next.x / 420) * 46;
      const lane = (Math.abs(next.y - laneAt) < 92 || next.x < 330 || next.x > 2270) && next.stop === undefined;
      if (!v.ghost && v.signal !== lane) game.toggleSignal();
      game.frame(0.1);
    }
    return "time";
  }, seconds);

async function toChart(page: Page, cargo = "crude"): Promise<void> {
  await page.locator("#play").click();
  await page.locator(`#cargo-${cargo}`).click();
  await expect(page.locator("#plan")).toBeVisible();
}
async function cleanPlan(page: Page): Promise<void> {
  for (let i = 0; i < 25 && !(await page.evaluate(() => window.__running.chart.clean)); i += 1) await page.locator("#hint").click();
  await expect(page.locator("#plan h2")).toHaveText(/clean/i);
}

test("plan a clean route, sail it, dock, and carry on after a reload", async ({ page }) => {
  await expect(page.locator("h1")).toHaveText("Running Dark");
  await toChart(page);
  await expect(page.locator("#plan h2")).not.toHaveText("A clean plan");
  await cleanPlan(page);
  await page.locator("#sail").click();
  await expect(page.locator("#sig")).toContainText("Signal on");
  expect(await sailOn(page)).toBe("port");
  await expect(page.locator(".card h2")).toHaveText("Docked at Belmar");
  await expect(page.locator(".sum")).toContainText("$48,300");
  await page.locator("#next").click();
  await expect(page.locator(".card h2")).toHaveText("The shipyard");
  await page.locator("#yard-engine").click();
  await expect(page.locator("#yard-engine")).toContainText("fitted");
  await page.reload();
  await page.locator("#cont").click();
  await expect(page.locator("#yard-engine")).toContainText("fitted");
  await page.locator("#next").click();
  await expect(page.locator(".card")).toContainText("Night 2 of 8");
});

test("dragging a dot changes the line, and sliding the time moves everyone", async ({ page }) => {
  await toChart(page);
  const dot = (await page.evaluate(() => window.__running.chart.dots()))[2]!;
  const chips = await page.locator("#chips").textContent();
  await page.mouse.move(dot.x, dot.y);
  await page.mouse.down();
  await page.mouse.move(dot.x + 40, dot.y + 25, { steps: 4 });
  await page.mouse.up();
  expect(await page.locator("#chips").textContent()).not.toBe(chips);
  await page.locator("#go").click();
  const t = Number(await page.locator("#when").inputValue());
  await page.waitForTimeout(500);
  expect(Number(await page.locator("#when").inputValue())).toBeGreaterThan(t + 1);
});

test("real time at sea: the ship moves, the signal works, and the radar notices", async ({ page }) => {
  await toChart(page);
  await page.locator("#sail").click();
  const ticks = (): Promise<number> => page.evaluate(() => window.__running.trip.v.ticks);
  const a = await ticks();
  await page.waitForTimeout(1500);
  const b = await ticks();
  expect(b - a).toBeGreaterThan(11);
  expect(b - a).toBeLessThan(21);
  await page.locator("#sig").click();
  await expect(page.locator("#sig")).toContainText("Signal off");
  await expect(page.locator("#say")).toContainText("Port radar sees a ship with no signal");
});

test("being spotted slows time, shows where each order leads, and obeys", async ({ page }) => {
  await toChart(page);
  await page.evaluate(() => {
    window.__running.c.night = 2;
    window.__running.plan("crude");
  });
  await page.locator("#sail").click();
  expect(await sailOn(page)).toBe("orders");
  await expect(page.locator("#orders h2")).toContainText("has seen you. Orders, captain?");
  const before = await page.evaluate(() => window.__running.trip.v.ticks);
  await page.waitForTimeout(600);
  expect((await page.evaluate(() => window.__running.trip.v.ticks)) - before).toBeLessThanOrEqual(1);
  expect(await page.locator("#orders .list button").count()).toBeGreaterThanOrEqual(4);
  await page.locator("#order-hold").click();
  await expect(page.locator("#give")).toHaveText("Hold course");
  await page.locator("#redraw").click();
  await expect(page.locator("#plan")).toBeVisible();
  await expect(page.locator("#stand")).toHaveCount(0);
  await page.locator("#sail").click();
  await expect(page.locator("#orders")).toBeHidden();
  await expect(page.locator("#acts")).toBeVisible();
});

test("a boarding can be talked through, and paid for", async ({ page }) => {
  await toChart(page);
  await page.evaluate(() => {
    window.__running.c.night = 2;
    window.__running.plan("crude");
  });
  await page.locator("#sail").click();
  await sailOn(page);
  await page.locator("#order-board").click();
  await page.locator("#give").click();
  await expect(page.locator(".card h2")).toContainText("Explain.");
  await page.locator("#say-pay").click();
  await expect(page.locator(".card h2")).toHaveText("They let you go");
  await page.locator("#next").click();
  await expect(page.locator("#sheet")).toBeHidden();
  expect(await page.evaluate(() => window.__running.trip.pay)).toBeLessThan(42_000);
});

test("everything stays on the screen at each step", async ({ page }) => {
  const fits = async (ids: readonly string[]): Promise<void> => {
    const size = page.viewportSize()!;
    for (const id of ids) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(size.width + 1);
      expect(box.y, id).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, id).toBeLessThanOrEqual(size.height + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  };
  await toChart(page);
  await page.evaluate(() => {
    window.__running.c.night = 7;
    window.__running.c.fleets = 2;
    window.__running.plan("crates");
  });
  await page.locator("#sail").scrollIntoViewIfNeeded();
  await fits(["#sail", "#hint"]);
  await page.locator("#sail").click();
  await fits(["#sig", "#ghost", "#ask", "#pause", "#mute", "#info"]);
  await page.waitForTimeout(700);
  await page.locator("#ask").click();
  await fits(["#give", "#redraw", "#orders h2"]);
});

test("all eight nights can be played to an ending", async ({ page }) => {
  test.setTimeout(150_000);
  await page.locator("#play").click();
  const cargo = ["crude", "medicine", "crates", "crude", "crates", "crude", "crates", "crude"];
  for (let night = 0; night < 8; night += 1) {
    await expect(page.locator(".card")).toContainText(`Night ${night + 1} of 8`);
    await expect(page.locator(".intro")).not.toBeEmpty();
    await page.locator(`#cargo-${cargo[night]}`).click();
    for (let i = 0; i < 5 && (await page.locator("#hint").isEnabled()); i += 1) await page.locator("#hint").click();
    if (!(await page.locator("#sail").isEnabled())) await page.evaluate(() => window.__running.plan("crude"));
    await page.locator("#sail").click();
    for (let turn = 0; turn < 40; turn += 1) {
      const what = await sailOn(page);
      if (what === "port") break;
      expect(what).not.toBe("time");
      if (what === "orders") await page.locator("#give").click();
      if (what === "boarded") {
        await page.locator("#say-pay").click();
        await page.locator("#next").click();
      }
    }
    await expect(page.locator(".news")).not.toBeEmpty();
    if (night >= 1 && night < 7) await expect(page.locator(".log")).not.toBeEmpty();
    await page.locator("#next").click();
    if (night < 7) {
      await expect(page.locator(".card h2")).toHaveText("The shipyard");
      await page.locator("#next").click();
    }
  }
  await expect(page.locator("h1")).toHaveText(/The ship is yours|The bank takes the ship/);
  console.log("ended with", await page.evaluate(() => window.__running.c.money), await page.locator("h1").textContent());
});

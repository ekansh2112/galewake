// Takes the store screenshots from the real game. Needs the dev server (npm run dev:running).
// Usage: node scripts/running-screenshots.mjs <folder>
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = process.argv[2] ?? "store-screenshots";
const sizes = { "android-phone": [405, 720, 8 / 3], "iphone-6.9": [440, 956, 3], "iphone-6.3": [402, 874, 3], "ipad-13": [1032, 1376, 2] };
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

/** Sails with a careful crew until the condition holds. */
const sail = (page, until) =>
  page.evaluate((until) => {
    const g = window.__running;
    const done = new Function("g", "v", `return ${until}`);
    for (let i = 0; i < 1500 && g.mode === "sea"; i += 1) {
      const { v } = g.trip;
      if (done(g, v)) return;
      if (g.trip.slow) document.getElementById("give").click();
      else if (g.paused) (document.querySelector("#mend,#help,#say-pay") ?? document.querySelector("#next")).click();
      const n = v.route[Math.min(v.leg + 1, v.route.length - 1)];
      const lane = (Math.abs(n.y - v.sea.lane(n.x)) < 92 || n.x < 330 || n.x > 2270) && n.stop === undefined;
      if (!v.ghost && v.signal !== lane) g.toggleSignal();
      g.frame(0.1);
    }
  }, until);

async function shoot(name, [width, height, deviceScaleFactor]) {
  mkdirSync(`${out}/${name}`, { recursive: true });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  // Somebody who knows the game: no tutorial, no first-time explanations
  await page.addInitScript(() => {
    localStorage.setItem("running-dark.seen", "true");
    localStorage.setItem("running-dark.lessons", '["all"]');
    localStorage.setItem("running-dark.zoomed", "true");
  });
  await page.goto("http://127.0.0.1:5174/running-dark.html");
  await page.waitForSelector("html[data-ready]");
  const shot = async (file) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}/${file}.png` });
  };
  const at = (sea, night) => page.evaluate(([sea, night]) => (window.__running.startAt(sea, night), (window.__running.c.ease = "calm"), window.__running.plan("crude")), [sea, night]);
  const plan = async () => {
    for (let i = 0; i < 12 && !(await page.evaluate(() => window.__running.chart.clean)); i += 1) {
      await page.evaluate(() => document.getElementById("hint").click());
      await page.waitForFunction(() => !window.__running.chart.thinking);
    }
  };
  const closeOrders = () =>
    page.evaluate(() => {
      window.__running.trip.slow = null;
      document.getElementById("orders").hidden = true;
      document.getElementById("photo").hidden = true;
    });
  const quiet = () => page.evaluate(() => (document.getElementById("say").hidden = true));
  await at("strait", 1);
  await plan();
  await shot("1-plan-the-route");
  await page.locator("#sail").click();
  await sail(page, "v.loaded > 1.5");
  await quiet();
  await shot("2-meet-the-buyer");
  await at("strait", 2);
  await page.evaluate(() => (document.getElementById("sail").disabled ? document.getElementById("hint").click() : 0));
  await page.waitForFunction(() => !window.__running.chart.thinking);
  await page.locator("#sail").click();
  await sail(page, "g.trip.slow");
  await page.waitForTimeout(700);
  await shot("3-give-the-order");
  await closeOrders();
  await at("ice", 2);
  await plan();
  await page.locator("#sail").click();
  await sail(page, "v.loaded > 1");
  await quiet();
  await shot("4-hide-beside-ice");
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("strait", 3);
    g.c.scenes = ["ines", "doctor"];
    g.ashore();
  });
  await shot("5-meet-the-crew");
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("ring", 2);
    Object.assign(g.c.learned, { exitX: 900 });
    g.plan("medicine");
    document.getElementById("sail").disabled = false;
    document.getElementById("sail").click();
    g.morning(false);
  });
  await shot("6-read-the-morning");
  await page.close();
}
await Promise.all(Object.entries(sizes).map(([name, size]) => shoot(name, size)));
await browser.close();

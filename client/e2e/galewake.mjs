import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const FRONTEND = process.env.GALEWAKE_URL || "http://127.0.0.1:4173";
const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";

fs.mkdirSync(ARTIFACTS, { recursive: true });

function fail(message) {
  throw new Error(message);
}

async function shot(page, name) {
  const dest = path.join(ARTIFACTS, name);
  await page.evaluate(async () => {
    const canvas = document.querySelector("#sea");
    if (!canvas) return;
    let snap = document.getElementById("webgl-snap");
    if (!snap) {
      snap = document.createElement("img");
      snap.id = "webgl-snap";
      snap.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;";
      document.body.append(snap);
    }
    const url = canvas.toDataURL("image/png");
    await new Promise((resolve) => {
      snap.onload = () => resolve(null);
      snap.src = url;
      if (snap.complete) resolve(null);
    });
  });
  await page.waitForTimeout(40);
  await page.screenshot({ path: dest, fullPage: true });
  return dest;
}

async function runViewport(browser, viewport, tag) {
  const errors = [];
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto(FRONTEND, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });

  await page.waitForSelector("#title-screen", { timeout: 15000 });
  await page.waitForSelector("#play-now", { timeout: 5000 });
  await page.waitForFunction(() => window.__galewakeReady, null, { timeout: 20000 });
  await page.waitForTimeout(250);
  const title = await page.locator("#title-screen").innerText();
  if (!title.includes("GALEWAKE") || !title.includes("PLAY NOW")) {
    fail(`${tag}: title screen missing brand or Play`);
  }
  await shot(page, `${tag}_title.png`);

  await page.click("#play-now");
  await page.waitForSelector("#contract-board", { timeout: 20000 });
  await page.click("#contract-bounty");
  await page.waitForSelector("#sail-hud", { timeout: 20000 });
  await page.waitForFunction(() => window.__galewakeReady && window.__galewake, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  const start = await page.evaluate(() => window.__galewake.getState());
  if (start.shieldMs <= 0) fail(`${tag}: 3s spawn shield missing`);
  const shieldText = await page.locator("#shield-pill").innerText();
  if (!shieldText.includes("SHIELD")) fail(`${tag}: shield pill missing`);
  await shot(page, `${tag}_gameplay.png`);

  const before = await page.evaluate(() => window.__galewake.getState());
  await page.keyboard.down("d");
  await page.waitForTimeout(450);
  await page.keyboard.up("d");
  const moved = await page.evaluate(() => window.__galewake.getState());
  if (Math.hypot(moved.x - before.x, moved.y - before.y) < 1.5) {
    fail(`${tag}: ship did not move`);
  }

  await page.evaluate(() => window.__galewake.fire());
  await page.waitForTimeout(120);
  const fired = await page.evaluate(() => window.__galewake.getState());
  if (fired.shots < 1) fail(`${tag}: fire did not spawn a volley`);

  await page.evaluate(() => window.__galewake.dash());
  await page.waitForTimeout(80);
  const dashed = await page.evaluate(() => window.__galewake.getState());
  if (dashed.dashReady) fail(`${tag}: dash did not enter cooldown`);

  await page.keyboard.press("m");
  await page.waitForSelector("#sea-chart", { timeout: 5000 });
  await page.waitForTimeout(250);
  await shot(page, `${tag}_map.png`);
  await page.click("#map-close");
  await page.waitForSelector("#sail-hud", { timeout: 5000 });

  await page.keyboard.down("a");
  await page.keyboard.down("s");
  await page.waitForTimeout(1800);
  await page.keyboard.up("a");
  await page.keyboard.up("s");
  const dockReady = await page.evaluate(() => window.__galewake.getState());
  if (!dockReady.dockReady && !dockReady.nearHarbor) fail(`${tag}: harbor ring not detected`);
  await page.keyboard.press("e");
  await page.waitForSelector("#harbor-sheet", { timeout: 5000 });
  await page.waitForTimeout(280);
  const harbor = await page.locator("#harbor-sheet").innerText();
  if (!harbor.includes("SHIPYARD") || !harbor.includes("Hull Armor") || !harbor.includes("SAIL OUT")) {
    fail(`${tag}: shipyard sheet incomplete: ${harbor}`);
  }
  await shot(page, `${tag}_harbor.png`);

  if (errors.length) fail(`${tag} console/page errors:\n${errors.join("\n")}`);
  await page.close();
  return { tag, start, moved, fired, dashed };
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const desktop = await runViewport(browser, { width: 1280, height: 720 }, "desktop");
const mobile = await runViewport(browser, { width: 844, height: 390 }, "mobile");

console.log(JSON.stringify({ ok: true, desktop, mobile }, null, 2));
await browser.close();

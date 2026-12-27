import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const FRONTEND = process.env.GALEWAKE_URL || "http://127.0.0.1:4173";
const API = process.env.VITE_API_URL || "http://127.0.0.1:8000";
const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";
const HANDLE = "kairo";

fs.mkdirSync(ARTIFACTS, { recursive: true });

function fail(message) {
  throw new Error(message);
}

async function shot(page, name) {
  const dest = path.join(ARTIFACTS, name);
  await page.screenshot({ path: dest, fullPage: true });
  return dest;
}

async function api(pathname, init) {
  const response = await fetch(`${API}${pathname}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { ok: response.ok, status: response.status, json };
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-gpu"],
});

const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.goto(FRONTEND, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });

await page.waitForSelector("#handle-input", { timeout: 15000 });
await page.fill("#handle-input", HANDLE);
await page.getByRole("button", { name: "SET SAIL AS GUEST" }).click();
await page.waitForSelector("text=HOME PORT", { timeout: 15000 });
await page.waitForFunction(() => window.__galewakeReady && window.__galewake, null, { timeout: 15000 });
await page.waitForFunction(() => window.__galewakeHarbor?.synced === true, null, { timeout: 20000 });
await shot(page, "e2e_home_port.png");

await page.getByRole("button", { name: "SET SAIL!" }).click();
await page.waitForSelector("#sail-hud", { state: "visible", timeout: 10000 });
await page.waitForTimeout(900);

const labels = await page.evaluate(() => window.__galewake.getBoatLabels());
const lowered = labels.map((label) => label.toLowerCase());
if (lowered.filter((label) => label === "@kairo").length !== 1) {
  fail(`Duplicate or missing @kairo labels: ${labels.join(", ")}`);
}
const fake = ["@mira", "@tala", "@solen", "@renji", "@nora", "@veyra", "@bryn"];
if (lowered.some((label) => fake.includes(label))) {
  fail(`Fake human bots still sailing: ${labels.join(", ")}`);
}
if (!labels.includes("Raider Sloop") || !labels.includes("Merchant")) {
  fail(`NPC labels missing: ${labels.join(", ")}`);
}

const feel = await page.evaluate(() => window.__galewake.getFeelState());
if (feel.shipTexture.width < 256 || feel.shipTexture.height < 256) {
  fail(`Ship texture is not high-DPI: ${JSON.stringify(feel.shipTexture)}`);
}
if (feel.nearby.crates < 1 || feel.nearby.rings < 1 || feel.nearby.raiders < 1 || feel.nearby.forts < 1) {
  fail(`Opening sea is too empty: ${JSON.stringify(feel.nearby)}`);
}

const mute = await page.locator("#mute-btn").innerText();
if (!mute.includes("🔊") && !mute.includes("🔇")) fail("Mute toggle missing from HUD");
const compass = await page.locator("#compass-arrow").innerText();
if (!compass.includes("Fort") && !compass.includes("Bank") && !compass.includes("Home Port")) {
  fail(`Objective compass missing: ${compass}`);
}

await page.evaluate(() => window.__galewake.teleportNearRaider());
await page.waitForTimeout(200);
await page.evaluate(() => window.__galewake.fireSalvo());
await page.keyboard.press("f");
await page.waitForTimeout(250);
await shot(page, "v2_action_combat.png");

await page.evaluate(() => window.__galewake.gust());
await page.waitForTimeout(180);
const afterGust = await page.evaluate(() => window.__galewake.getFeelState());
if (afterGust.gustReady) fail("Gust Dash did not enter cooldown");

await page.evaluate(() => window.__galewake.takeDamage("Raider Shot"));
await page.waitForTimeout(80);
const feed = await page.locator("#combat-feed").innerText();
if (!feed.includes("Raider Shot") || !feed.includes("-1")) {
  fail(`Damage feed missing: ${feed}`);
}

await page.evaluate(() => window.__galewake.heal());
await page.evaluate(() => window.__galewake.teleportNearFort());
await page.waitForTimeout(250);
for (let i = 0; i < 6; i += 1) {
  await page.evaluate(() => window.__galewake.fireSalvo());
  await page.waitForTimeout(160);
}
const fortHud = await page.locator("body").innerText();
if (fortHud.includes("Cutter Down!")) fail("Fort raid sank the cutter before the screenshot");
await shot(page, "v2_fort_raid.png");

await page.keyboard.press("m");
await page.waitForSelector(".fullmap", { timeout: 5000 });
const legend = await page.locator(".map-legend").innerText();
if (!legend.includes("Home Port") || !legend.includes("Pirate Fort") || !legend.includes("Raider")) {
  fail(`Full map legend missing: ${legend}`);
}
await shot(page, "v2_full_map.png");
await page.getByRole("button", { name: "Close" }).click();

const token = await page.evaluate(() => localStorage.getItem("galewake.token"));
if (!token) fail("Guest JWT missing after harbor sync");
const health = await api("/health");
if (!health.ok) fail("Harbor /health failed");

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
mobile.on("pageerror", (err) => errors.push(String(err)));
mobile.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
await mobile.goto(FRONTEND, { waitUntil: "networkidle" });
await mobile.evaluate(() => {
  localStorage.clear();
});
await mobile.reload({ waitUntil: "networkidle" });
await mobile.fill("#handle-input", HANDLE);
await mobile.getByRole("button", { name: "SET SAIL AS GUEST" }).click();
await mobile.waitForSelector("text=HOME PORT", { timeout: 15000 });
await mobile.getByRole("button", { name: "SET SAIL!" }).click();
await mobile.waitForSelector("#sail-hud", { state: "visible", timeout: 10000 });
await mobile.waitForTimeout(800);
await mobile.evaluate(() => window.__galewake.gust());
await mobile.waitForTimeout(200);
const mobileFeel = await mobile.evaluate(() => window.__galewake.getFeelState());
if (mobileFeel.nearby.crates < 1 || mobileFeel.nearby.forts < 1) {
  fail(`Mobile opening sea is too empty: ${JSON.stringify(mobileFeel.nearby)}`);
}
await shot(mobile, "v2_mobile_action.png");

if (errors.length) fail(`Console/page errors:\n${errors.join("\n")}`);

console.log(JSON.stringify({
  ok: true,
  labels,
  feel,
  afterGust,
  feed,
  screenshots: [
    "v2_action_combat.png",
    "v2_fort_raid.png",
    "v2_full_map.png",
    "v2_mobile_action.png",
  ],
}, null, 2));

await browser.close();

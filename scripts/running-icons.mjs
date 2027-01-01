// Draws Running Dark's app icon, start screen and store pictures from the game's own ships.
// Needs the dev server (npm run dev:running). Usage: node scripts/running-icons.mjs [store pictures folder]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const res = "running-app/android/app/src/main/res";
const store = process.argv[2] ?? "running-app/store";
mkdirSync(store, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage();
await page.goto("http://127.0.0.1:5174/running-dark.html");
await page.waitForSelector("html[data-ready]");

/** kind: "full" has water behind it, "front" is the adaptive icon's top layer, "round" is cut to a circle. */
const draw = (w, h, kind, title = "") =>
  page.evaluate(async ([w, h, kind, title]) => {
    const { SHIPS, GLOW } = await import("/src/running/view/art.ts");
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    // Apple refuses pictures that could be see-through
    const g = c.getContext("2d", { alpha: kind === "front" || kind === "round" });
    const s = Math.min(w, h);
    if (kind === "round") {
      g.beginPath();
      g.arc(w / 2, h / 2, s / 2, 0, 7);
      g.clip();
    }
    if (kind !== "front") {
      g.fillStyle = kind === "splash" ? "#05221f" : "#07342f";
      g.fillRect(0, 0, w, h);
    }
    // The adaptive icon is cropped to its middle two thirds, and a start screen wants a small ship.
    const unit = (s / 100) * (kind === "front" ? 0.62 : kind === "splash" ? 0.42 : 0.92);
    const cx = title ? w * 0.76 : w / 2;
    const cy = h / 2;
    if (kind === "full" || kind === "round") {
      g.fillStyle = "#11504a";
      for (let i = 0; i < 60; i += 1) g.fillRect(((i * 0.618) % 1) * w, ((i * i * 0.137 + i * 0.29) % 1) * h, unit * 9, unit * 0.9);
    }
    g.lineWidth = unit * 2.2;
    g.strokeStyle = "#a8ffd8";
    g.globalAlpha = 0.9;
    g.setLineDash([unit * 7, unit * 5]);
    g.beginPath();
    g.arc(cx, cy, unit * 42, 0, 7);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 0.5;
    g.drawImage(GLOW.warm, cx - unit * 45, cy - unit * 32, unit * 70, unit * 70);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    const stack = SHIPS.tanker;
    const px = unit * 1.55;
    const shape = (dx, dy, slice, shade) => {
      g.save();
      g.translate(cx + dx, cy + dy);
      g.rotate(0.85);
      if (shade) {
        g.fillStyle = "#01100e99";
        g.beginPath();
        g.ellipse(0, 0, 7.5 * px, 24 * px, 0, 0, 7);
        g.fill();
      } else g.drawImage(slice, -7 * px, -23 * px, 14 * px, 46 * px);
      g.restore();
    };
    shape(unit * 4, unit * 8, null, true);
    stack.forEach((slice, i) => {
      for (let k = 0; k < 3; k += 1) shape(0, unit * 6 - (i + k / 3) * px * 0.95, slice, false);
    });
    if (title) {
      g.fillStyle = "#e6f7ee";
      g.font = `700 ${h * 0.2}px "Chakra Petch"`;
      title.split(" ").forEach((word, i) => g.fillText(word, w * 0.07, h * (0.42 + i * 0.2)));
      g.font = `400 ${h * 0.062}px Barlow`;
      g.fillStyle = "#a8ffd8";
      g.fillText("Plan the route. Watch it hold.", w * 0.074, h * 0.76);
    }
    return c.toDataURL("image/png").split(",")[1];
  }, [w, h, kind, title]);
const save = async (path, ...args) => writeFileSync(path, Buffer.from(await draw(...args), "base64"));

for (const [name, k] of [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]]) {
  await save(`${res}/mipmap-${name}/ic_launcher.png`, 48 * k, 48 * k, "full");
  await save(`${res}/mipmap-${name}/ic_launcher_round.png`, 48 * k, 48 * k, "round");
  await save(`${res}/mipmap-${name}/ic_launcher_foreground.png`, 108 * k, 108 * k, "front");
}
for (const [name, w, h] of [["mdpi", 320, 480], ["hdpi", 480, 800], ["xhdpi", 720, 1280], ["xxhdpi", 960, 1600], ["xxxhdpi", 1280, 1920]]) {
  await save(`${res}/drawable-port-${name}/splash.png`, w, h, "splash");
  await save(`${res}/drawable-land-${name}/splash.png`, h, w, "splash");
}
await save(`${res}/drawable/splash.png`, 480, 320, "splash");
await save(`${store}/icon-512.png`, 512, 512, "full");
await save(`${store}/icon-1024.png`, 1024, 1024, "full");
await save(`${store}/feature-1024x500.png`, 1024, 500, "full", "Running Dark");
await browser.close();

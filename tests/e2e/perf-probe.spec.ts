import { test } from "@playwright/test";
import { dockIsland, startVoyage } from "./helpers";

// Frame-time probe for CI only (PERF_PROBE=1). Prints where an island frame's time goes.
test.skip(!process.env.PERF_PROBE, "perf probe runs only when PERF_PROBE=1");

type G = { loop: { actualFps: number; delta: number }; scene: { getScene: (k: string) => any } };

async function measure(page: import("@playwright/test").Page, label: string, ms = 2500): Promise<void> {
  const r = await page.evaluate(async (span) => {
    const game = (window as unknown as { __galewakeGame: G }).__galewakeGame;
    const scene = game.scene.getScene("island") ?? game.scene.getScene("sea");
    const orig = scene.update.bind(scene);
    let upd = 0;
    let frames = 0;
    scene.update = (t: number, d: number) => {
      const a = performance.now();
      orig(t, d);
      upd += performance.now() - a;
      frames += 1;
    };
    const t0 = performance.now();
    await new Promise((res) => setTimeout(res, span));
    const wall = performance.now() - t0;
    scene.update = orig;
    const kinds: Record<string, number> = {};
    for (const c of scene.children.list as Array<{ type: string; visible: boolean }>) {
      const k = c.type + (c.visible ? "" : "(hidden)");
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    return { frameMs: wall / Math.max(1, frames), updateMs: upd / Math.max(1, frames), frames, kinds };
  }, ms);
  console.log(`PERF ${label}: frame ${r.frameMs.toFixed(1)} ms, update ${r.updateMs.toFixed(1)} ms, frames ${r.frames}, objects ${JSON.stringify(r.kinds)}`);
}

async function hide(page: import("@playwright/test").Page, what: string): Promise<void> {
  await page.evaluate((w) => {
    const game = (window as unknown as { __galewakeGame: G }).__galewakeGame;
    const scene = game.scene.getScene("island");
    for (const c of scene.children.list as Array<{ type: string; texture?: { key: string }; setVisible: (v: boolean) => void }>) {
      if (w === "tilemap" && c.type.startsWith("Tilemap")) c.setVisible(false);
      if (w === "graphics" && c.type === "Graphics") c.setVisible(false);
      if (w === "images" && (c.type === "Image" || c.type === "Sprite")) c.setVisible(false);
      if (w === "text" && c.type === "Text") c.setVisible(false);
    }
  }, what);
}

test("island frame-time probe", async ({ page }) => {
  test.setTimeout(240_000);
  await startVoyage(page);
  await measure(page, "sea");
  for (const id of ["lantern-quay", "iron-spire"]) {
    await page.evaluate(() => window.__galewake?.newVoyage());
    await page.waitForTimeout(500);
    await dockIsland(page, id);
    await measure(page, `${id} all`);
    await hide(page, "tilemap");
    await measure(page, `${id} no tilemap`);
    await hide(page, "graphics");
    await measure(page, `${id} no tilemap+graphics`);
    await hide(page, "text");
    await measure(page, `${id} no tilemap+graphics+text`);
    await hide(page, "images");
    await measure(page, `${id} nothing but HUD`);
  }
});

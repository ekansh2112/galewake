import { test } from "@playwright/test";
import { dockIsland, startVoyage } from "./helpers";

// Frame-time probe for CI only (PERF_PROBE=1). Prints where an island frame's time goes.
test.skip(!process.env.PERF_PROBE, "perf probe runs only when PERF_PROBE=1");

type G = { loop: { actualFps: number; delta: number }; scene: { getScene: (k: string) => any } };

async function measure(page: import("@playwright/test").Page, label: string, ms = 2500): Promise<void> {
  const r = await page.evaluate(async (span) => {
    type Ev = { on: (n: string, f: () => void) => void; off: (n: string, f: () => void) => void };
    const game = (window as unknown as { __galewakeGame: G & { events: Ev } }).__galewakeGame;
    const active = (window as unknown as { __galewake?: { scene?: string } }).__galewake?.scene ?? "island";
    const scene = game.scene.getScene(active);
    let upd = 0;
    let ren = 0;
    let frames = 0;
    let a = 0;
    let b = 0;
    const onStep = () => (a = performance.now());
    const onPost = () => (upd += performance.now() - a);
    const onPre = () => (b = performance.now());
    const onRen = () => {
      ren += performance.now() - b;
      frames += 1;
    };
    game.events.on("step", onStep);
    game.events.on("poststep", onPost);
    game.events.on("prerender", onPre);
    game.events.on("postrender", onRen);
    const t0 = performance.now();
    await new Promise((res) => setTimeout(res, span));
    const wall = performance.now() - t0;
    game.events.off("step", onStep);
    game.events.off("poststep", onPost);
    game.events.off("prerender", onPre);
    game.events.off("postrender", onRen);
    const kinds: Record<string, number> = {};
    for (const c of scene.children.list as Array<{ type: string; visible: boolean }>) {
      const k = c.type + (c.visible ? "" : "(hidden)");
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const n = Math.max(1, frames);
    return { frameMs: wall / n, updateMs: upd / n, renderMs: ren / n, frames, kinds };
  }, ms);
  console.log(`PERF ${label}: frame ${r.frameMs.toFixed(1)} ms, update ${r.updateMs.toFixed(1)} ms, render ${r.renderMs.toFixed(1)} ms, frames ${r.frames}, objects ${JSON.stringify(r.kinds)}`);
}

test("island frame-time probe", async ({ page }) => {
  test.setTimeout(240_000);
  await startVoyage(page);
  await measure(page, "sea all");
  for (const id of ["lantern-quay", "iron-spire"]) {
    await page.evaluate(() => window.__galewake?.newVoyage());
    await page.waitForTimeout(500);
    await dockIsland(page, id);
    await measure(page, `${id} all`);
    await layers(page, "foam");
    await measure(page, `${id} no foam layer`);
    await layers(page, "baked");
    await measure(page, `${id} ground baked into one screen texture`);
    await layers(page, "none");
    await measure(page, `${id} no ground at all`);
  }
});

async function layers(page: import("@playwright/test").Page, mode: string): Promise<void> {
  await page.evaluate((m) => {
    const game = (window as unknown as { __galewakeGame: G }).__galewakeGame;
    const scene = game.scene.getScene("island");
    const list = scene.children.list as Array<any>;
    const tl = list.filter((c) => c.type.startsWith("Tilemap"));
    const ground = tl.find((l) => l.layer?.name === "ground");
    const foam = tl.find((l) => l.layer?.name === "foam");
    if (m === "foam") foam?.setVisible(false);
    if (m === "baked") {
      const cam = scene.cameras.main;
      const rt = scene.add.renderTexture(cam.scrollX, cam.scrollY, 1280, 720).setOrigin(0, 0).setDepth(1);
      rt.setName("probe-rt");
      rt.draw(ground, -cam.scrollX, -cam.scrollY);
      rt.render?.();
      ground?.setVisible(false);
    }
    if (m === "none") {
      for (const c of list) if (c.name === "probe-rt") c.setVisible(false);
    }
  }, mode);
}

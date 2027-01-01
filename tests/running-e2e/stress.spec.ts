import { expect, test } from "@playwright/test";

// Presses whatever it can reach, in any order, in every sea: nothing may break or get stuck.
for (const sea of ["strait", "shallows", "ice", "ring"]) {
  test(`random tapping in ${sea}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/running-dark.html");
    await page.waitForSelector("html[data-ready]");
    const seen = await page.evaluate(async (at) => {
      let seed = at.length * 7919;
      const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const game = window.__running;
      game.startAt(at as never, 3);
      // On Calm the mate always helps, so a line on rocks never stops the run.
      game.c.ease = "calm";
      const modes: Record<string, number> = {};
      const until = performance.now() + 20_000;
      let stuck = 0;
      let last = "";
      while (performance.now() < until) {
        // Touching the chart calls the mate off, so let a hint finish, as a person would
        while (game.chart.thinking) game.chart.draw(0);
        const all = [...document.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.disabled && b.offsetParent);
        // Leaving the run would end the test early, so only when there is nothing else to press.
        const stay = all.filter((b) => !["quit", "back"].includes(b.id));
        const open = stay.length ? stay : all;
        // A sheet on top (a boarding, the pause menu) must be answered, or the run would wait on it forever.
        const sheet = document.getElementById("sheet")!;
        const answers = [...sheet.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.id !== "quit" && b.id !== "back");
        // A page with nothing but a way back is left by it
        if (!sheet.hidden && !answers.length) document.getElementById("back")?.click();
        else if (!sheet.hidden && answers.length && random() < 0.8) answers[Math.floor(random() * answers.length)]!.click();
        else if (random() < 0.5 || game.mode !== "sea") open[Math.floor(random() * open.length)]?.click();
        if (game.mode === "chart" && random() < 0.12) {
          const grips = [...game.chart.dots(), ...game.chart.handles()];
          const dot = grips[Math.floor(random() * grips.length)];
          if (dot) {
            const canvas = document.getElementById("c")!;
            const send = (type: string, x: number, y: number): void => void canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
            canvas.setPointerCapture = () => undefined;
            send("pointerdown", dot.x, dot.y);
            send("pointermove", dot.x + random() * 80 - 40, dot.y + random() * 80 - 40);
            send("pointerup", 0, 0);
          }
        }
        for (let i = 0; i < 6; i += 1) game.frame(0.1);
        modes[game.mode] = (modes[game.mode] ?? 0) + 1;
        const now = `${game.mode}${game.c.sea}${game.c.night}${game.trip.v.ticks}${document.getElementById("sheet")!.textContent}`;
        stuck = now === last ? stuck + 1 : 0;
        last = now;
        if (stuck > 400) return { modes, stuck: now.slice(0, 200) };
        if (Math.random() < 0.02) await new Promise((r) => setTimeout(r));
      }
      return { modes, stuck: "", nights: game.c.log.length };
    }, sea);
    expect(errors).toEqual([]);
    expect(seen.stuck).toBe("");
    expect(seen.modes["sea"]).toBeGreaterThan(5);
    console.log(sea, JSON.stringify(seen));
  });
}

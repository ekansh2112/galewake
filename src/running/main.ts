import { Game } from "./game.ts";

// Canvas text only uses a web font once it has loaded, so wait for it (two seconds at most).
const font = Promise.race([document.fonts.load('700 20px "Chakra Petch"'), new Promise((done) => setTimeout(done, 2000))]);
void font.catch(() => undefined).then(() => {
  const game = new Game();
  let last = performance.now();
  const frame = (t: number): void => {
    const seconds = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    game.frame(seconds);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // For the UI tests. Left out of the builds people get.
  if (import.meta.env.DEV || import.meta.env["VITE_TEST"]) Object.assign(window, { __running: game });
  document.documentElement.dataset["ready"] = "1";
});

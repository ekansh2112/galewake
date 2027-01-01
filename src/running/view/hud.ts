import { ISLES, PORT_A, PORT_B, RADAR, laneY, type Pt } from "../core/sea.ts";
import { LOAD_SECONDS, bandX, cloudX, now, shipAt, type Voyage } from "../core/voyage.ts";
import type { SeaScene } from "./SeaScene.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const SOON = 3.5;

/** Everything on the sea screen that isn't the sea. */
export class Hud {
  private readonly labels = new Map<string, HTMLSpanElement>();
  private readonly mini = $<HTMLCanvasElement>("mini").getContext("2d")!;
  private sayFor = 0;
  private miniIn = 0;
  private shown = "";

  constructor(act: { signal(): void; ghost(): void }) {
    $("signal").onclick = act.signal;
    $("ghost").onclick = act.ghost;
  }

  say(text: string, seconds = 3.5): void {
    const p = $("say");
    p.textContent = text;
    p.hidden = !text;
    this.sayFor = seconds;
  }

  update(v: Voyage, scene: SeaScene, seconds: number): void {
    this.sayFor -= seconds;
    if (this.sayFor <= 0) $("say").hidden = true;
    const left = v.night.sat - (now(v) % v.night.sat);
    const over = bandX(v) !== null;
    const sat = $("sat");
    sat.classList.toggle("soon", over || left < SOON);
    sat.querySelector("b")!.textContent = over ? "Overhead" : `0:${String(Math.ceil(left)).padStart(2, "0")}`;
    sat.querySelector("u")!.style.width = over ? "100%" : `${(1 - left / v.night.sat) * 100}%`;
    const heat = $("heat");
    heat.classList.toggle("hot", v.heat >= 60);
    heat.querySelector("b")!.textContent = v.heat >= 100 ? "Hunted" : v.heat >= 60 ? "High" : v.heat >= 20 ? "Watched" : "Quiet";
    heat.querySelector("u")!.style.width = `${v.heat}%`;
    $("dark").classList.toggle("on", !v.signal);

    const wait = Math.ceil(v.ghostWait);
    const state = `${v.signal}|${v.ghost ? Math.ceil(v.ghost.left) : ""}|${wait}|${v.night.ghost}`;
    if (state !== this.shown) {
      this.shown = state;
      const s = $("signal");
      s.className = v.signal ? "on" : "off";
      s.innerHTML = v.signal ? "Signal on<small>everyone sees you</small>" : `Signal off<small>${v.ghost ? "your ghost is broadcasting" : "you’re dark"}</small>`;
      const g = $<HTMLButtonElement>("ghost");
      g.hidden = !v.night.ghost;
      g.disabled = v.ghost !== null || wait > 0;
      g.innerHTML = `Cast ghost<small>${v.ghost ? `${Math.ceil(v.ghost.left)}s left` : wait ? `ready in ${wait}s` : "ready"}</small>`;
    }

    const names: Array<[string, string, Pt, number, string]> = v.traders.map((t) => [t.name, t.name, t, 26, ""]);
    if (v.signal) names.push(["you", "You", shipAt(v), 30, "you"]);
    if (v.ghost) names.push(["you", "“You”", v.ghost, 30, "you"]);
    v.patrols.forEach((p) => p.renn && names.push(["renn", "Captain Renn", p, 32, "renn"]));
    v.night.stops.forEach((s, i) => names.push([`stop${i}`, v.stopsDone > i ? "" : i === v.stopsDone && v.loaded > 0 ? `Loading ${Math.round((v.loaded / LOAD_SECONDS) * 100)}%` : s.name, { x: s.x + (s.vx ?? 0) * now(v), y: s.y + (s.vy ?? 0) * now(v) }, 34, ""]));
    const live = new Set<string>();
    for (const [id, text, at, up, css] of names) {
      live.add(id);
      let span = this.labels.get(id);
      if (!span) {
        span = document.createElement("span");
        $("labels").append(span);
        this.labels.set(id, span);
      }
      if (span.textContent !== text) span.textContent = text;
      if (span.className !== css) span.className = css;
      const p = scene.project(at);
      span.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - up * 2).toFixed(1)}px) translateX(-50%)`;
    }
    for (const [id, span] of this.labels) span.hidden = !live.has(id);

    this.miniIn -= seconds;
    if (this.miniIn <= 0) {
      this.miniIn = 0.15;
      this.chart(v);
    }
  }

  private chart(v: Voyage): void {
    const g = this.mini;
    const k = 300 / 2600;
    const dot = (p: Pt, r: number, color: string): void => {
      g.fillStyle = color;
      g.fillRect(Math.round(p.x * k - r), Math.round(p.y * k - r), r * 2, r * 2);
    };
    g.clearRect(0, 0, 300, 173);
    g.fillStyle = "#1a4d4f";
    for (let x = 320; x < 2280; x += 26) g.fillRect(x * k, (laneY(x) - 92) * k, 4, 184 * k);
    g.strokeStyle = "#6b6a48";
    for (const p of [PORT_A, PORT_B]) {
      g.beginPath();
      g.arc(p.x * k, p.y * k, RADAR * k, 0, 7);
      g.stroke();
    }
    g.fillStyle = "#3c6a55";
    for (const i of ISLES) g.fillRect((i.x - i.r) * k, (i.y - i.r * 0.9) * k, i.r * 2 * k, i.r * 1.8 * k);
    g.fillStyle = "#7fa9a8";
    for (const c of v.clouds) g.fillRect((cloudX(c, now(v)) - 100 * c.size) * k, (c.y - 50 * c.size) * k, 200 * c.size * k, 100 * c.size * k);
    for (let i = v.leg; i < v.route.length; i += 9) dot(v.route[i]!, 1.5, "#ff9a7a");
    const band = bandX(v);
    if (band !== null) {
      g.fillStyle = "#fff";
      g.fillRect(band * k - 1.5, 0, 3, 173);
    }
    for (const p of v.patrols) if (!p.unknown) dot(p, p.renn ? 5 : 4, p.renn ? "#ff8a7a" : "#ff4b3a");
    v.night.stops.forEach((s, i) => i >= v.stopsDone && dot({ x: s.x + (s.vx ?? 0) * now(v), y: s.y + (s.vy ?? 0) * now(v) }, 4.5, "#ffc46b"));
    dot(shipAt(v), 5, "#ffffff");
  }
}

// The chart table: draw a line, slide the time, and see where everyone will be.
import type { Standing } from "../core/campaign.ts";
import { hinting, type Thinking } from "../core/orders.ts";
import { LANE_HALF, TICK, clamp, dist, isDry, tideOver, type Pt, type Sample } from "../core/sea.ts";
import { BERG_CORE, DRONE, SIGHT, bandX, cloudX, forecast, now, routeOf, sightOf, stopAt, type Forecast, type Mark, type Meeting, type Voyage } from "../core/voyage.ts";
import type { SeaView } from "./seaView.ts";
import { sound } from "./sound.ts";

export const STANDING: Record<Standing, string> = { ask: "Ask me", cloud: "Run for cloud", ghost: "Cast a ghost", hold: "Hold course" };
export const clockOf = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** More bends than this only make a mess. */
const MOST = 16;
const photosOf = (n: number): string => (n === 1 ? "One photo" : n === 2 ? "Two photos" : `${n} photos`);
const INK = "#1d2a33";
const RED = "#c8321f";
const GREEN = "#1f6b5c";
const PASS: Record<Meeting, string> = { lane: "you’re in the lane", fleet: "among the boats", cloud: "under cloud", ghost: "sees your ghost", open: "sees you" };

export interface ChartOptions {
  title: string;
  /** Opened at sea, to redraw what's left of the line. */
  sea: boolean;
  /** What's new tonight, said once above the time. */
  note?: string;
  /** Explain the dots, for the very first chart. */
  teach: boolean;
  /** Photos that get the cargo seized, and those they already have. */
  limit: number;
  photos: number;
  /** Hints left tonight, and whether the mate may redraw the whole line when one change won't do. */
  hints: number;
  whole: boolean;
  onHint(): void;
  standing: Standing;
  onStanding(s: Standing): void;
  onSail(route: readonly Sample[]): void;
}

export class Chart {
  private v!: Voyage;
  private marks: Mark[] = [];
  private options!: ChartOptions;
  private route: Sample[] = [];
  private f!: Forecast;
  private t = 0;
  private playing = false;
  private moved = false;
  private held = -1;
  /** Where the finger went down, to tell a tap from a drag. */
  private down: { x: number; y: number; old: boolean; moved?: boolean } | null = null;
  private time = 0;
  private stuck = false;
  /** The mate, working on a hint. */
  thinking: Thinking | null = null;
  private readonly panel = document.getElementById("plan")!;

  constructor(private readonly view: SeaView) {}

  open(v: Voyage, marks: Mark[], options: ChartOptions): void {
    Object.assign(this, { v, marks, options, playing: false, moved: false, held: -1, down: null });
    this.panel.hidden = false;
    this.judge();
  }

  private get end(): number {
    return now(this.v) + this.f.seconds;
  }

  /** Works the line out again and jumps to the first trouble on it. */
  private judge(): void {
    this.stuck = false;
    this.thinking = null;
    this.route = routeOf(this.v, this.marks);
    this.f = forecast(this.v, this.route);
    const first = [...this.f.satellites.filter((s) => s.how === "open"), ...this.f.seen, ...this.f.ground, ...this.f.drones].sort((a, b) => a.t - b.t)[0];
    this.t = clamp(first?.t ?? now(this.v) + TICK, now(this.v), this.end);
    this.write();
  }

  private write(): void {
    const { f, options, v } = this;
    const count = f.open + f.seen.length + f.ground.length + f.drones.length;
    const mystery = v.patrols.some((p) => p.unknown);
    const title = this.thinking
      ? "The mate is looking…"
      : this.stuck
      ? "No easy fix. Try another way round."
      : f.rocks
        ? "Your line runs onto rocks"
        : f.boarded
          ? `They’ll board you at ${clockOf(f.boarded.t)}`
          : f.radar
            ? "Port radar will see you"
            : count
              ? `${count} ${count === 1 ? "problem" : "problems"} on this line`
              : mystery
                ? "Clean, as far as you know"
                : "A clean plan";
    const note = options.note && !this.moved ? options.note : options.teach && !this.moved ? "Pull the red line to bend it. Slide the time to see where everyone will be." : v.night.stops.some((s) => s.vx) && !this.moved && !options.sea ? "A buyer is on the move. Your line meets her where she’ll be." : mystery && !options.sea ? "One patrol was last seen in the dashed circle. Nobody knows where it is now." : "";
    const moments = [
      ...f.satellites.map((s) => ({ t: s.t, text: `Satellite, ${s.how === "cloud" && v.sea.bergs ? "behind ice" : PASS[s.how]}`, bad: s.how === "open" })),
      ...f.seen.map((s) => ({ t: s.t, text: `${s.renn ? "Renn" : "A patrol"} sees you`, bad: true })),
      ...f.ground.map((s) => ({ t: s.t, text: v.sea.bergs ? "You hit an iceberg" : "You run aground", bad: true })),
      ...f.drones.map((s) => ({ t: s.t, text: "A drone sees you", bad: true })),
      ...(f.boarded ? [{ t: f.boarded.t, text: "Boarded", bad: true }] : []),
    ].sort((a, b) => a.t - b.t);
    // What this line would cost, said before you sail it
    const shots = options.photos + f.open;
    const verdict = shots >= options.limit
        ? `${photosOf(shots)}: they’ll be waiting at the dock, and take the cargo.`
        : shots
          ? `${photosOf(shots)}: you lose ${shots * options.limit === 2 ? "half" : shots === 1 ? "a third of" : "two thirds of"} your pay.`
          : f.boarded || f.seen.length || f.drones.length || f.radar
            ? "No photos, but you’ll have to talk or run your way out."
            : "";
    const go = f.rocks ? "Move your line off the rocks" : options.sea ? "Sail the new line" : count || f.radar ? "Sail it anyway" : "Sail it";
    this.panel.innerHTML = `<h2>${title}</h2>${verdict ? `<p id="verdict" class="${shots >= options.limit ? "bad" : ""}">${verdict}</p>` : ""}${note ? `<p>${note}</p>` : ""}
      <div id="time"><button id="go">${this.playing ? "Stop" : "Play"}</button><input type="range" id="when" aria-label="Time" min="${now(v)}" max="${this.end}" step="0.1" value="${this.t}"><span id="whenT">${clockOf(this.t)}</span></div>
      <div id="chips">${moments.map((m, i) => `<button class="${m.bad ? "bad" : ""}" id="moment${i}">${clockOf(m.t)}<br>${m.text}</button>`).join("")}</div>
      ${options.sea ? "" : `<div id="stand"><span>If seen:</span>${(Object.keys(STANDING) as Standing[]).filter((s) => s !== "ghost" || v.night.ghost).map((s) => `<button id="stand-${s}" class="${options.standing === s ? "sel" : ""}">${{ ask: "Ask me", cloud: v.sea.bergs ? "Ice" : "Cloud", ghost: "Ghost", hold: "Hold" }[s]}</button>`).join("")}</div>`}
      <div id="end"><button class="alt" id="hint" ${!this.thinking && options.hints > 0 && (count || f.radar || f.rocks) ? "" : "disabled"}>Hint${Number.isFinite(options.hints) ? `<small>${options.hints} left</small>` : ""}</button><button class="go" id="sail" ${f.rocks ? "disabled" : ""}>${go}</button></div>`;
    const on = (id: string, act: () => void): void => {
      const b = document.getElementById(id);
      if (b) b.onclick = act;
    };
    moments.forEach((m, i) => on(`moment${i}`, () => {
      this.playing = false;
      this.t = m.t;
      this.write();
    }));
    document.getElementById("when")!.oninput = (e) => {
      this.playing = false;
      this.t = Number((e.target as HTMLInputElement).value);
      document.getElementById("whenT")!.textContent = clockOf(this.t);
    };
    on("go", () => {
      this.playing = !this.playing;
      if (this.playing && this.t > this.end - 1) this.t = now(v);
      this.write();
    });
    for (const s of Object.keys(STANDING) as Standing[]) on(`stand-${s}`, () => {
      options.standing = s;
      options.onStanding(s);
      this.write();
    });
    on("hint", () => {
      this.thinking = hinting(v, this.marks, Math.random, options.whole);
      this.write();
    });
    on("sail", () => {
      this.thinking = null;
      this.panel.hidden = true;
      options.onSail(this.route);
    });
  }

  /** Lets the mate think for a few thousandths of a second. */
  private think(): void {
    const until = performance.now() + 9;
    while (this.thinking && performance.now() < until) {
      const step = this.thinking.next();
      if (!step.done) continue;
      this.thinking = null;
      sound.tone(step.value ? 640 : 200, 0.12, "triangle", 0.05);
      if (step.value) {
        this.options.hints -= 1;
        this.options.onHint();
        this.marks = step.value;
        this.moved = true;
        this.judge();
      } else {
        this.stuck = true;
        this.write();
      }
    }
  }

  // ---------- Dragging ----------
  private frame(): { k: number; x: number; y: number; w: number; h: number } {
    const { width, height } = this.view;
    const side = width >= 700 && width >= height;
    const w = width - (side ? 330 : 0);
    const h = height - (side ? 0 : this.panel.offsetHeight);
    const k = Math.min(w / 1620, (h - 56) / 960);
    return { k, x: w / 2 - 1330 * k, y: 48 + (h - 56) / 2 - (this.v.south ? 1010 : 500) * k, w, h };
  }
  /** Where the draggable dots are on the page. Also used by the UI tests. */
  dots(): Pt[] {
    const { k, x, y } = this.frame();
    const box = this.view.canvas.getBoundingClientRect();
    return this.marks.flatMap((m) => (m.fixed ? [] : [{ x: box.left + x + m.x * k, y: box.top + y + m.y * k }]));
  }
  /** Spots on the line that can be pulled into a new bend. */
  handles(): Pt[] {
    const { k, x, y } = this.frame();
    const box = this.view.canvas.getBoundingClientRect();
    return this.spare().map((p) => ({ x: box.left + x + p.x * k, y: box.top + y + p.y * k }));
  }
  /** The middle of every straight stretch, unless it's already short. */
  private spare(): Pt[] {
    const spots = this.spots();
    return spots.slice(1).flatMap((b, i) => {
      const a = spots[i]!;
      return dist(a, b) < 150 ? [] : [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
    });
  }
  /** The marks, with moving buyers where you'd meet them. */
  private spots(): Mark[] {
    return this.marks.map((m): Mark => (m.stop === undefined ? m : { ...m, ...(this.route.find((s) => s.stop === m.stop) ?? m), stop: m.stop }));
  }
  /** Which stretch between two marks a point is nearest to, and how far away it is. */
  private stretch(at: Pt): { after: number; d: number } {
    const spots = this.spots();
    let best = { after: 0, d: Infinity };
    for (let i = 0; i < spots.length - 1; i += 1) {
      const a = spots[i]!;
      const b = spots[i + 1]!;
      const u = clamp(((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / Math.max(1, dist(a, b) ** 2), 0, 1);
      const d = dist(at, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      if (d < best.d) best = { after: i, d };
    }
    return best;
  }
  get clean(): boolean {
    return !this.f.open && !this.f.seen.length && !this.f.boarded && !this.f.radar && !this.f.rocks;
  }

  grab(e: PointerEvent): void {
    const { k, x, y } = this.frame();
    const box = this.view.canvas.getBoundingClientRect();
    const at = { x: (e.clientX - box.left - x) / k, y: (e.clientY - box.top - y) / k };
    this.held = -1;
    this.playing = false;
    let near = 40 / k;
    this.marks.forEach((m, i) => {
      const d = dist(m, at);
      if (!m.fixed && d < near) {
        near = d;
        this.held = i;
      }
    });
    this.down = { x: e.clientX, y: e.clientY, old: this.held >= 0 };
    if (this.held < 0 && this.marks.length < MOST) {
      // Not on a dot, but on the line itself: make a new bend there
      const { after, d } = this.stretch(at);
      const onLine = Math.min(d, ...this.route.filter((_, i) => i % 6 === 0).map((s) => dist(s, at)));
      if (onLine < 34 / k) {
        this.marks.splice(after + 1, 0, { x: clamp(at.x, 545, 2115), y: clamp(at.y, 60, 1440) });
        this.held = after + 1;
        this.moved = true;
        this.judge();
      }
    }
    if (this.held >= 0) sound.tone(500, 0.05, "triangle", 0.04);
  }
  drag(e: PointerEvent): void {
    if (this.held < 0 || !this.down) return;
    if (!this.down.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6) return;
    this.down.moved = true;
    const { k, x, y } = this.frame();
    const box = this.view.canvas.getBoundingClientRect();
    this.marks[this.held] = { x: clamp((e.clientX - box.left - x) / k, 545, 2115), y: clamp((e.clientY - box.top - y) / k, 60, 1440) };
    this.moved = true;
    this.judge();
  }
  drop(): void {
    // A tap on a dot, without moving it, takes the bend out again
    if (this.held >= 0 && this.down?.old && !this.down.moved) {
      this.marks.splice(this.held, 1);
      sound.tone(320, 0.08, "triangle", 0.05);
      this.judge();
    }
    this.held = -1;
  }

  // ---------- Drawing ----------
  draw(seconds: number): void {
    if (this.thinking) this.think();
    const { v, f } = this;
    this.time += seconds;
    if (this.playing) {
      this.t = Math.min(this.end, this.t + seconds * 7);
      (document.getElementById("when") as HTMLInputElement).value = String(this.t);
      document.getElementById("whenT")!.textContent = clockOf(this.t);
      if (this.t >= this.end) {
        this.playing = false;
        this.write();
      }
    }
    const g = this.view.g;
    const V = this.frame();
    const k = V.k;
    const X = (x: number): number => V.x + x * k;
    const Y = (y: number): number => V.y + y * k;
    const t = this.t;
    const index = clamp(Math.round((t - now(v)) / TICK), 0, f.trace.length - 1);
    const size = clamp(38 * k, 13, 17);
    const words = (text: string, x: number, y: number, color = INK, align: CanvasTextAlign = "center"): void => {
      g.font = `700 ${size}px "Chakra Petch", sans-serif`;
      g.textAlign = align;
      g.fillStyle = color;
      g.fillText(text, x, y);
    };
    const circle = (x: number, y: number, r: number): void => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
    };
    g.globalAlpha = 1;
    g.fillStyle = "#d9d2ba";
    g.fillRect(0, 0, this.view.width, this.view.height);
    g.save();
    g.beginPath();
    g.rect(0, 0, V.w, V.h);
    g.clip();
    g.fillStyle = "#e9e4d2";
    g.fillRect(X(180), Y(20), 2240 * k, 1460 * k);
    g.strokeStyle = "#1d2a3318";
    g.lineWidth = 1;
    for (let x = 200; x < 2420; x += 110) {
      g.beginPath();
      g.moveTo(X(x), Y(20));
      g.lineTo(X(x), Y(1480));
      g.stroke();
    }
    for (let y = 20; y < 1480; y += 110) {
      g.beginPath();
      g.moveTo(X(180), Y(y));
      g.lineTo(X(2420), Y(y));
      g.stroke();
    }

    // Lane, ports, islands
    const lane = (offset: number, back = false): void => {
      for (let i = 0; i <= 49; i += 1) {
        const x = 320 + (back ? 49 - i : i) * 40;
        g.lineTo(X(x), Y(v.sea.lane(x) + offset));
      }
    };
    g.fillStyle = "#2f7d7026";
    g.beginPath();
    lane(-LANE_HALF);
    lane(LANE_HALF, true);
    g.fill();
    g.strokeStyle = "#2f7d70";
    g.lineWidth = 1.5;
    g.setLineDash([3, 5]);
    for (const o of [-LANE_HALF, LANE_HALF]) {
      g.beginPath();
      lane(o);
      g.stroke();
    }
    g.strokeStyle = "#8a6d2f";
    for (const p of [v.sea.from, v.sea.to]) {
      circle(X(p.x), Y(p.y), v.sea.radar * k);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = "#b9b08f";
    for (const i of v.sea.isles) {
      g.beginPath();
      g.ellipse(X(i.x), Y(i.y), i.r * 1.1 * k, i.r * 0.95 * k, 0, 0, 7);
      g.fill();
    }
    for (const i of v.sea.ice) {
      g.fillStyle = "#ffffff88";
      g.strokeStyle = "#8fa9b5";
      g.setLineDash([2, 4]);
      g.beginPath();
      g.ellipse(X(i.x), Y(i.y), i.rx * k, i.ry * k, 0, 0, 7);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      words("Ice", X(i.x), Y(i.y) + 4, "#5d7a88");
    }
    // Sandbanks fill in as the tide leaves them
    for (const s of v.sea.shoals) {
      const dry = isDry(s, t);
      g.fillStyle = dry ? "#c9a25a" : "#c9a25a33";
      g.strokeStyle = "#8a6420";
      g.lineWidth = dry ? 2.5 : 1;
      if (!dry) g.setLineDash([3, 4]);
      circle(X(s.x), Y(s.y), s.r * k);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      if (dry) words("Dry", X(s.x), Y(s.y) + 4, "#4a3208");
      else {
        // An arrow for which way the water is going
        const up = tideOver(s, t) > tideOver(s, t - 0.5) ? -1 : 1;
        g.fillStyle = "#8a6420";
        g.beginPath();
        g.moveTo(X(s.x), Y(s.y) + up * 7);
        g.lineTo(X(s.x) - 6, Y(s.y) - up * 3);
        g.lineTo(X(s.x) + 6, Y(s.y) - up * 3);
        g.fill();
      }
    }
    g.lineWidth = 1.5;
    for (const c of v.clouds) {
      if (v.sea.bergs) {
        g.fillStyle = "#5d86a02b";
        g.strokeStyle = "#47708c";
        g.beginPath();
        g.ellipse(X(cloudX(c, t)), Y(c.y), 118 * c.size * k, 66 * c.size * k, 0, 0, 7);
        g.fill();
        g.stroke();
        const core = Math.sqrt(BERG_CORE);
        g.fillStyle = "#fff";
        g.beginPath();
        g.ellipse(X(cloudX(c, t)), Y(c.y), 118 * c.size * core * k, 66 * c.size * core * k, 0, 0, 7);
        g.fill();
        g.stroke();
        continue;
      }
      g.fillStyle = "#5d86a04d";
      g.strokeStyle = "#47708c";
      g.beginPath();
      g.ellipse(X(cloudX(c, t)), Y(c.y), 118 * c.size * k, 66 * c.size * k, 0, 0, 7);
      g.fill();
      g.stroke();
    }
    for (const q of v.fleets) {
      g.fillStyle = "#2f7d7044";
      g.strokeStyle = "#1f5a50";
      g.lineWidth = 2;
      circle(X(q.x), Y(q.y), 100 * k);
      g.fill();
      g.stroke();
      words("Boats", X(q.x), Y(q.y) + 4, "#1f5a50");
    }
    words("Port radar", X(640), Y(v.south ? 1180 : 410), "#8a6d2f", "left");
    words("Shipping lane", X(1300), Y(v.sea.lane(1300)) + size * 0.35, "#1f5a50");
    const band = bandX(v, t);
    if (band !== null) {
      g.fillStyle = "#ffffffaa";
      g.fillRect(X(band) - 12, Y(20), 24, 1460 * k);
      g.fillStyle = INK;
      g.fillRect(X(band) - 1, Y(20), 2, 1460 * k);
    }

    // Your line
    g.strokeStyle = RED;
    g.lineWidth = 3.5;
    g.lineJoin = "round";
    g.beginPath();
    for (let i = 0; i < this.route.length; i += 3) g.lineTo(X(this.route[i]!.x), Y(this.route[i]!.y));
    g.stroke();
    // Moving buyers are met away from where they start, so their dot sits at the meeting.
    const spots = this.spots();
    g.lineWidth = 1;
    g.globalAlpha = 0.45;
    g.beginPath();
    for (const m of spots) g.lineTo(X(m.x), Y(m.y));
    g.stroke();
    g.globalAlpha = 1;

    // Patrols at this moment
    g.lineWidth = 2;
    for (const p of v.patrols.filter((q) => q.unknown)) {
      const cx = p.beat.reduce((a, q) => a + q.x, 0) / p.beat.length;
      const cy = p.beat.reduce((a, q) => a + q.y, 0) / p.beat.length;
      g.strokeStyle = RED;
      g.setLineDash([7, 7]);
      circle(X(cx), Y(cy), 290 * k);
      g.stroke();
      g.setLineDash([]);
      words("Last seen here", X(cx), Y(cy) + 5, RED);
    }
    v.patrols.filter((q) => !q.unknown).forEach((p, i) => {
      const spot = f.trace[index]?.[i];
      if (!spot) return;
      const [x, y, a, mode] = spot;
      if (p.drone) {
        g.strokeStyle = "#7a3fa855";
        g.lineWidth = 1.5;
        g.setLineDash([2, 5]);
        g.beginPath();
        for (let j = 0; j < p.beat.length; j += 5) g.lineTo(X(p.beat[j]!.x), Y(p.beat[j]!.y));
        g.closePath();
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#7a3fa833";
        circle(X(x), Y(y), DRONE.range * k);
        g.fill();
        g.fillStyle = "#7a3fa8";
        circle(X(x), Y(y), 5);
        g.fill();
        words("Drone", X(x), Y(y) - 10, "#7a3fa8");
        return;
      }
      g.strokeStyle = "#c8321f55";
      g.lineWidth = 1.5;
      g.setLineDash([4, 5]);
      g.beginPath();
      for (let j = 0; j < p.beat.length; j += 8) g.lineTo(X(p.beat[j]!.x), Y(p.beat[j]!.y));
      g.closePath();
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = mode === "chase" ? "#c8321f77" : "#c8321f33";
      g.beginPath();
      g.moveTo(X(x), Y(y));
      g.arc(X(x), Y(y), sightOf(v, p, "") * k, a - Math.PI / 2 - SIGHT.angle, a - Math.PI / 2 + SIGHT.angle);
      g.fill();
      g.save();
      g.translate(X(x), Y(y));
      g.rotate(a);
      g.fillStyle = RED;
      g.beginPath();
      g.moveTo(0, -11);
      g.lineTo(6, 7);
      g.lineTo(-6, 7);
      g.fill();
      g.restore();
      if (p.renn) words("Renn", X(x) + 10, Y(y) + 16, RED, "left");
    });
    v.night.stops.forEach((s, i) => {
      if (!s.vx || i < v.stopsDone) return;
      const at = stopAt(s, t);
      const far = stopAt(s, this.end);
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.setLineDash([2, 5]);
      g.beginPath();
      g.moveTo(X(at.x), Y(at.y));
      g.lineTo(X(far.x), Y(far.y));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = INK;
      g.beginPath();
      g.ellipse(X(at.x), Y(at.y), 9, 5, 0, 0, 7);
      g.fill();
    });

    const pin = (q: Pt, label: string, bad: boolean): void => {
      const x = clamp(X(q.x), 14, V.w - 14);
      const y = Y(q.y);
      g.fillStyle = bad ? RED : GREEN;
      circle(x, y - 22, 11);
      g.fill();
      g.beginPath();
      g.moveTo(x - 5, y - 13);
      g.lineTo(x + 5, y - 13);
      g.lineTo(x, y - 3);
      g.fill();
      g.fillStyle = "#fff";
      g.font = '700 14px "Chakra Petch", sans-serif';
      g.textAlign = "center";
      g.fillText(label, x, y - 17);
    };
    // Faint rings where the line can be pulled
    g.lineWidth = 2;
    g.strokeStyle = RED;
    g.fillStyle = "#ffffffb0";
    for (const p of this.marks.length < MOST ? this.spare() : []) {
      circle(X(p.x), Y(p.y), 6 + (this.moved ? 0 : Math.sin(this.time * 4) * 1.5));
      g.fill();
      g.stroke();
    }
    f.satellites.forEach((s, i) => pin(s.at, String(i + 1), s.how === "open"));
    for (const s of [...f.seen, ...f.ground, ...f.drones]) pin(s.at, "!", true);
    spots.forEach((m, i) => {
      g.fillStyle = m.fixed ? INK : "#fff";
      g.strokeStyle = RED;
      g.lineWidth = 3.5;
      circle(X(m.x), Y(m.y), m.fixed ? 7 : i === this.held ? 14 : 9 + (this.moved ? 0 : Math.sin(this.time * 4) * 1.5));
      g.fill();
      if (!m.fixed) g.stroke();
      if (m.stop !== undefined) words(v.night.stops[m.stop]!.name, X(m.x), Y(m.y) + (v.south ? 26 : -14));
    });
    const me = f.ship[index]!;
    g.save();
    g.translate(X(me.x), Y(me.y));
    g.rotate(me.a);
    g.fillStyle = INK;
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -15);
    g.quadraticCurveTo(8, -6, 6, 12);
    g.lineTo(-6, 12);
    g.quadraticCurveTo(-8, -6, 0, -15);
    g.fill();
    g.stroke();
    g.restore();
    if (!this.options.sea) words(`From ${v.sea.from.name}`, Math.max(8, X(v.sea.from.x) - 12), Y(v.sea.lane(560)) + 30, INK, "left");
    words(`To ${v.sea.to.name}`, Math.min(V.w - 8, X(v.sea.to.x) + 14), Y(v.sea.lane(2080)) + 34, INK, "right");
    g.font = '700 20px "Chakra Petch", sans-serif';
    g.textAlign = "left";
    g.fillStyle = INK;
    g.fillText(this.options.title, 14, 30);
    g.restore();
  }
}

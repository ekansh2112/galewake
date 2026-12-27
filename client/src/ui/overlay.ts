import { audio } from "../audio/audio";
import { boatPower, upgradeCost, upgradePreview } from "../core/upgrades";
import { MODULE_META, UPGRADE_ORDER, type CaptainProfile, type ModuleId, type ScreenId } from "../core/types";
import type { Game, HudState } from "../engine/Game";

export class Overlay {
  root: HTMLElement;
  profile: CaptainProfile;
  game: Game | null = null;
  screen: ScreenId = "title";
  live = 142;

  constructor(root: HTMLElement, profile: CaptainProfile | null) {
    this.root = root;
    this.profile = profile ?? {
      handle: "",
      authProvider: "guest",
      bankedGold: 800,
      upgrades: { wing: 1, vane: 1, astrolabe: 1, plating: 1 },
      beacons: {},
      lifetimeBanked: 0,
      voyagesCompleted: 0,
    };
    this.render();
  }

  setProfile(profile: CaptainProfile): void {
    this.profile = profile;
    if (this.screen === "harbor" || this.screen === "title") this.render();
  }

  setLive(live: number): void {
    this.live = live > 0 ? live : 142;
    const pill = this.root.querySelector("#live-pill");
    if (pill) pill.textContent = `●  ${this.live} ${this.live === 1 ? "Sailor" : "Sailors"} Live`;
  }

  attach(game: Game): void {
    this.game = game;
    game.onHud = (hud) => this.paintHud(hud);
    game.onScreen = (screen) => {
      this.screen = screen;
      this.render();
    };
  }

  showTitle(): void {
    this.screen = "title";
    this.render();
  }

  render(): void {
    this.root.innerHTML = "";
    if (this.screen === "title") this.root.append(this.title());
    if (this.screen === "sail" || this.screen === "paused") this.root.append(this.sailHud());
    if (this.screen === "harbor") this.root.append(this.harbor());
    if (this.screen === "map") this.root.append(this.map());
    if (this.screen === "sunk") this.root.append(this.sunk());
    if (this.game) this.paintHud(this.game.getHud());
  }

  paintHud(hud: HudState): void {
    const hearts = this.root.querySelector("#hearts");
    if (hearts) {
      hearts.innerHTML = Array.from({ length: hud.maxHull }, (_, i) =>
        `<span class="${i < hud.hull ? "heart on" : "heart"}">♥</span>`,
      ).join("");
    }
    const shield = this.root.querySelector("#shield-pill");
    if (shield) {
      const secs = Math.ceil(hud.shieldMs / 1000);
      shield.classList.toggle("hidden", hud.shieldMs <= 0);
      shield.textContent = `${secs}s SHIELD`;
    }
    const banked = this.root.querySelector("#banked-gold");
    if (banked) banked.textContent = hud.banked.toLocaleString();
    const unbanked = this.root.querySelector("#unbanked-gold");
    if (unbanked) unbanked.textContent = `+${hud.unbanked}`;
    const objective = this.root.querySelector("#objective");
    if (objective) objective.textContent = hud.objective;
    const dock = this.root.querySelector("#dock-btn");
    if (dock) dock.classList.toggle("hidden", !hud.dockReady || hud.screen !== "sail");
    const dash = this.root.querySelector("#dash-btn") as HTMLElement | null;
    if (dash) dash.style.setProperty("--ready", String(hud.dashRatio));
    const mute = this.root.querySelector("#mute-btn");
    if (mute) mute.textContent = hud.muted ? "🔇" : "🔊";
    const feed = this.root.querySelector("#combat-feed");
    if (feed) {
      feed.textContent = hud.damageText;
      feed.classList.toggle("hidden", !hud.damageText);
    }
    this.drawRadar(hud);
  }

  private title(): HTMLElement {
    const wrap = el("div", "screen title-screen");
    wrap.id = "title-screen";
    wrap.innerHTML = `
      <div class="title-sky">
        <div class="sun"></div>
        <div class="cloud c1"></div>
        <div class="cloud c2"></div>
      </div>
      <div class="title-sea"></div>
      <div class="emblem">✦</div>
      <h1>GALEWAKE</h1>
      <div class="subtitle">OPEN-WORLD SEA RAIDS · MULTIPLAYER</div>
      <div class="live-pill" id="live-pill">●  ${this.live} ${this.live === 1 ? "Sailor" : "Sailors"} Live</div>
      <button class="play-now" id="play-now">PLAY NOW  ▶</button>
      <div class="auth-row">
        <button class="google-btn" id="google-btn"><span>G</span> Continue with Google</button>
        <button class="guest-btn" id="guest-btn">Play as Guest</button>
      </div>
      <div class="howto">
        <div class="howto-title">HOW TO PLAY · 3 SECONDS</div>
        <div class="howto-row">
          <div class="howto-card"><div class="howto-icon">🕹️</div><b>Steer</b><span>Drag thumbstick</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card gold"><div class="howto-icon">💣</div><b>Broadside</b><span>Tap FIRE</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card"><div class="howto-icon">⚓</div><b>Bank Gold</b><span>Dock at harbor</span></div>
        </div>
      </div>
    `;
    wrap.querySelector("#play-now")?.addEventListener("click", () => this.emitPlay("guest"));
    wrap.querySelector("#guest-btn")?.addEventListener("click", () => this.emitPlay("guest"));
    wrap.querySelector("#google-btn")?.addEventListener("click", () => this.emitPlay("google"));
    return wrap;
  }

  private sailHud(): HTMLElement {
    const wrap = el("div", "hud");
    wrap.id = "sail-hud";
    wrap.innerHTML = `
      <div class="hud-top">
        <div class="pill hearts" id="hearts"></div>
        <div class="pill shield hidden" id="shield-pill">3s SHIELD</div>
        <div class="pill objective" id="objective">⚔️ Redwake Fort</div>
        <div class="hud-tools">
          <button class="icon-btn" id="mute-btn">🔊</button>
          <button class="icon-btn" id="pause-btn">❚❚</button>
        </div>
        <canvas id="radar" width="92" height="92"></canvas>
      </div>
      <div class="gold-row">
        <div class="pill gold"><span>🪙 BANKED</span> <b id="banked-gold">0</b></div>
        <div class="pill gold dim"><span>🪙 UNBANKED</span> <b id="unbanked-gold">+0</b></div>
      </div>
      <div class="pill harbor-pill">⚓ SAFE HARBOR</div>
      <div class="combat-feed hidden" id="combat-feed"></div>
      <div class="stick-zone" id="stick-zone"><div class="stick" id="stick"><div class="knob" id="knob"></div></div></div>
      <div class="actions">
        <button class="map-btn" id="map-btn">MAP</button>
        <button class="dash-btn" id="dash-btn">DASH</button>
        <button class="fire-btn" id="fire-btn">FIRE</button>
      </div>
      <button class="dock-btn hidden" id="dock-btn">⚓ DOCK AT PORT <small>TAP</small></button>
    `;
    wrap.querySelector("#mute-btn")?.addEventListener("click", () => {
      audio.play("click");
      audio.toggleMute();
    });
    wrap.querySelector("#pause-btn")?.addEventListener("click", () => this.game?.togglePause());
    wrap.querySelector("#map-btn")?.addEventListener("click", () => this.game?.toggleMap());
    wrap.querySelector("#dash-btn")?.addEventListener("click", () => this.game?.dash());
    wrap.querySelector("#fire-btn")?.addEventListener("click", () => this.game?.fire());
    wrap.querySelector("#dock-btn")?.addEventListener("click", () => this.game?.dock());
    this.bindStick(wrap);
    return wrap;
  }

  private harbor(): HTMLElement {
    const wrap = el("div", "screen harbor-screen");
    wrap.id = "harbor-sheet";
    const power = boatPower(this.profile.upgrades);
    wrap.innerHTML = `
      <div class="harbor-hero">
        <div class="safe-badge">● SAFE HARBOR · INVULNERABLE</div>
        <div class="pill gold harbor-gold">🪙 ${this.profile.bankedGold.toLocaleString()} g</div>
        <div class="ship-card">
          <b>SLOOP MK II · POWER ${power}</b>
          <span>Isolated dock · Leaving grants 3s shield</span>
        </div>
      </div>
      <div class="cargo-banner">
        <div>
          <small>CARGO HOLD · AT RISK AT SEA</small>
          <b>+${this.game?.run.unbankedGold ?? 0} Unbanked Gold</b>
        </div>
        <button id="bank-all">BANK ALL</button>
      </div>
      <div class="yard-head"><span>SHIPYARD UPGRADES</span><em>Before → After</em></div>
      <div class="upgrade-grid" id="upgrade-grid"></div>
      <button class="sail-out" id="sail-out">⚓ SAIL OUT TO OPEN SEA<br><small>Starts with 3s Spawn Shield · Controls auto-ready</small></button>
    `;
    const grid = wrap.querySelector("#upgrade-grid")!;
    for (const module of UPGRADE_ORDER) {
      grid.append(this.upgradeCard(module));
    }
    wrap.querySelector("#bank-all")?.addEventListener("click", () => {
      audio.play("click");
      this.game?.bankAll();
      this.profile = this.game?.profile ?? this.profile;
      this.render();
    });
    wrap.querySelector("#sail-out")?.addEventListener("click", () => {
      audio.play("click");
      this.game?.sailOut();
    });
    return wrap;
  }

  private upgradeCard(module: ModuleId): HTMLElement {
    const level = this.profile.upgrades[module];
    const cost = upgradeCost(module, level);
    const preview = upgradePreview(module, level);
    const meta = MODULE_META[module];
    const locked = cost !== null && this.profile.bankedGold < cost;
    const maxed = cost === null;
    const card = el("div", "upgrade-card");
    const next = Math.min(5, level + 1);
    card.innerHTML = `
      <div class="upgrade-title">${meta.icon} ${meta.title} <span>LV ${level}→${next}</span></div>
      <div class="upgrade-stats">${preview.fromLabel} → <b>${preview.toLabel}</b></div>
      <div class="stat-bar"><i style="width:${Math.min(100, (preview.fromValue / Math.max(preview.toValue, 1)) * 100)}%"></i><em style="width:${Math.min(100, (preview.toValue / (preview.toValue + 8)) * 100)}%"></em></div>
      <button class="${locked || maxed ? "locked" : ""}">${maxed ? "MAXED" : locked ? `LOCKED · ${cost} g` : `UPGRADE · ${cost} g`}</button>
    `;
    card.querySelector("button")?.addEventListener("click", () => {
      if (maxed || locked) return;
      audio.play("click");
      window.dispatchEvent(new CustomEvent("galewake:upgrade", { detail: module }));
    });
    return card;
  }

  private map(): HTMLElement {
    const wrap = el("div", "screen map-screen");
    wrap.id = "sea-chart";
    const hud = this.game?.getHud();
    wrap.innerHTML = `
      <div class="map-head">
        <div>
          <h2>INFINITE SEA CHART</h2>
          <p>Procedural Open World · No Hard Walls</p>
        </div>
        <button class="icon-btn" id="map-close">✕</button>
      </div>
      <div class="chart" id="chart">
        <div class="chart-edge">↑ ENDLESS NORTH SEAS</div>
        <canvas id="chart-canvas"></canvas>
        <div class="chart-sector">SECTOR (${Math.round((hud?.x ?? 0) / 148)}, ${Math.round((hud?.y ?? 0) / 148)}) · ZOOM 1.2×</div>
      </div>
      <div class="map-legend">
        <span><i class="you"></i> You</span>
        <span><i class="harbor"></i> Safe Harbor</span>
        <span><i class="fort"></i> Raid Fort</span>
        <span><i class="rival"></i> Rivals</span>
      </div>
      <div class="waypoint-card" id="waypoint-card"></div>
    `;
    wrap.querySelector("#map-close")?.addEventListener("click", () => this.game?.toggleMap());
    requestAnimationFrame(() => this.drawChart());
    return wrap;
  }

  private sunk(): HTMLElement {
    const wrap = el("div", "screen sunk-screen");
    wrap.id = "sunk-sheet";
    const hud = this.game?.getHud();
    const lost = hud?.sunkLost ?? 0;
    const elapsed = hud?.runMs ?? 0;
    const mins = Math.floor(elapsed / 60000);
    const secs = Math.floor((elapsed % 60000) / 1000);
    wrap.innerHTML = `
      <div class="sunk-hero"></div>
      <div class="sunk-card">
        <div class="sunk-icon">⛵</div>
        <h2>SHIP SUNK</h2>
        <p>BACK AT SAFE HARBOR</p>
        <div class="shield-ready">3s SPAWN SHIELD READY</div>
        <div class="sunk-split">
          <div class="safe"><b>BANKED GOLD SAFE</b><strong>🪙 ${this.profile.bankedGold.toLocaleString()} g</strong><span>Always protected</span></div>
          <div class="lost"><b>UNBANKED LOST</b><strong>🪙 -${lost} g</strong><span>Only cargo on board</span></div>
        </div>
        <div class="sunk-stats">
          <span>⚔ ${hud?.fortsRaided ?? 0} Forts Raided</span>
          <span>☠ ${hud?.rivalsSunk ?? 0} Rival Sunk</span>
          <span>⏱ ${mins}m ${String(secs).padStart(2, "0")}s</span>
        </div>
        <button class="sail-again" id="sail-again">⚓ SAIL AGAIN</button>
        <button class="visit-yard" id="visit-yard">VISIT SHIPYARD</button>
      </div>
    `;
    wrap.querySelector("#sail-again")?.addEventListener("click", () => this.game?.sailAgain());
    wrap.querySelector("#visit-yard")?.addEventListener("click", () => this.game?.visitShipyard());
    return wrap;
  }

  private bindStick(wrap: HTMLElement): void {
    const zone = wrap.querySelector("#stick-zone") as HTMLElement | null;
    const knob = wrap.querySelector("#knob") as HTMLElement | null;
    if (!zone || !knob) return;
    const set = (event: PointerEvent, active: boolean) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = event.clientX - cx;
      let dy = event.clientY - cy;
      const max = 46;
      const mag = Math.hypot(dx, dy) || 1;
      if (mag > max) {
        dx = (dx / mag) * max;
        dy = (dy / mag) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.game?.setStick(dx / max, dy / max, active);
    };
    zone.addEventListener("pointerdown", (event) => {
      zone.setPointerCapture(event.pointerId);
      set(event, true);
    });
    zone.addEventListener("pointermove", (event) => {
      if (event.buttons || event.pressure > 0) set(event, true);
    });
    const end = () => {
      knob.style.transform = "translate(0,0)";
      this.game?.setStick(0, 0, false);
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
  }

  private drawRadar(hud: HudState): void {
    const canvas = this.root.querySelector("#radar") as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 92, 92);
    ctx.fillStyle = "rgba(15,23,42,0.72)";
    ctx.beginPath();
    ctx.arc(46, 46, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.5)";
    ctx.stroke();
    for (const blip of hud.radar) {
      const dx = (blip.x - hud.x) * 0.18;
      const dy = (blip.y - hud.y) * 0.18;
      if (Math.hypot(dx, dy) > 38) continue;
      ctx.fillStyle = blip.kind === "harbor" ? "#34d399" : blip.kind === "fort" ? "#f5b73b" : "#fb7185";
      ctx.beginPath();
      ctx.arc(46 + dx, 46 + dy, blip.kind === "fort" ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(46, 40);
    ctx.lineTo(50, 50);
    ctx.lineTo(42, 50);
    ctx.fill();
  }

  private drawChart(): void {
    const canvas = this.root.querySelector("#chart-canvas") as HTMLCanvasElement | null;
    const hud = this.game?.getHud();
    if (!canvas || !hud) return;
    const parent = canvas.parentElement!;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b3a4d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(125,211,252,0.18)";
    for (let x = 0; x < canvas.width; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    const scale = Math.min(canvas.width, canvas.height) / 520;
    const ox = canvas.width / 2 - hud.x * scale;
    const oy = canvas.height / 2 - hud.y * scale;
    const plot = (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale });
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const label = (text: string, x: number, y: number, color: string) => {
      ctx.font = "12px Outfit, sans-serif";
      const w = ctx.measureText(text).width;
      const spots = [
        [x + 12, y - 8],
        [x + 12, y + 16],
        [x - w - 12, y - 8],
        [x - w / 2, y + 22],
        [x - w / 2, y - 16],
      ];
      for (const spot of spots) {
        const lx = spot[0] ?? 0;
        const ly = spot[1] ?? 0;
        const rect = { x: lx, y: ly - 12, w, h: 14 };
        if (rect.x < 8 || rect.y < 28 || rect.x + w > canvas.width - 8 || rect.y + rect.h > canvas.height - 26) continue;
        if (placed.some((other) => rect.x < other.x + other.w + 6 && rect.x + rect.w + 6 > other.x && rect.y < other.y + other.h + 4 && rect.y + rect.h + 4 > other.y)) continue;
        placed.push(rect);
        ctx.fillStyle = color;
        ctx.fillText(text, lx, ly);
        return;
      }
    };
    const harbor = plot(0, 0);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(harbor.x, harbor.y, 10, 0, Math.PI * 2);
    ctx.fill();
    label("Safe Harbor", harbor.x, harbor.y, "#d1fae5");
    const you = plot(hud.x, hud.y);
    label("YOU", you.x, you.y, "#e0f2fe");
    let selected = hud.chart.forts[0];
    const forts = [...hud.chart.forts].sort(
      (a, b) => Math.hypot(a.x - hud.x, a.y - hud.y) - Math.hypot(b.x - hud.x, b.y - hud.y),
    );
    for (const fort of forts) {
      const p = plot(fort.x, fort.y);
      if (p.x < -20 || p.y < -20 || p.x > canvas.width + 20 || p.y > canvas.height + 20) continue;
      ctx.fillStyle = "#f5b73b";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fill();
      label(`${fort.name} ${"★".repeat(fort.stars)}`, p.x, p.y, "#fde68a");
      if (!selected || Math.hypot(fort.x - hud.x, fort.y - hud.y) < Math.hypot(selected.x - hud.x, selected.y - hud.y)) {
        selected = fort;
      }
    }
    for (const rival of hud.chart.rivals) {
      const p = plot(rival.x, rival.y);
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(you.x, you.y - 8);
    ctx.lineTo(you.x + 6, you.y + 6);
    ctx.lineTo(you.x - 6, you.y + 6);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = "#f5b73b";
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(you.x, you.y);
      const dest = plot(selected.x, selected.y);
      ctx.lineTo(dest.x, dest.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const card = this.root.querySelector("#waypoint-card");
      const dist = Math.round(Math.hypot(selected.x - hud.x, selected.y - hud.y));
      if (card) {
        card.innerHTML = `
          <div>
            <b>${selected.name} ${"★".repeat(selected.stars)}</b>
            <span>${dist}m · ${selected.stars} Cannon Towers · Live PvP Zone</span>
          </div>
          <em>~${selected.vaultGold} g</em>
          <button id="set-waypoint">SET WAYPOINT</button>
          <button id="recenter">RECENTER</button>
        `;
      }
    }
  }

  private emitPlay(kind: "guest" | "google"): void {
    audio.unlock();
    audio.play("click");
    window.dispatchEvent(new CustomEvent("galewake:play", { detail: kind }));
  }
}

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

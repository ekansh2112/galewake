import Phaser from "phaser";
import type { IslandLayout, MonsterKind } from "../core/islandLayout";
import { rectContains, slideMove } from "../core/islandLayout";
import { soundEngine } from "../audio/soundEngine";
import { WORLD, depthAt } from "./islandAmbience";

/** What the encounters need from the island scene. */
export interface EncounterHost {
  readonly layout: IslandLayout;
  readonly tier: number;
  readonly gateOpen: boolean;
  playerPos(): { x: number; y: number };
  dashing(): boolean;
  hurtPlayer(amount: number): void;
  spawnDrop(x: number, y: number, gold: number): void;
  showPopup(text: string, ms: number): void;
  floatDamage(x: number, y: number, damage: number): void;
  anyGuardSees(x: number, y: number): boolean;
  reportSeenCrime(): void;
  healHeart(): void;
  chargeArts(): void;
  prop(frame: string, x: number, footY: number, shadow?: string): Phaser.GameObjects.Image;
  glow(x: number, y: number, color: number, key: string): void;
  dropGlow(key: string): void;
  /** The trial is done: show the third sigil where it can be picked up. */
  revealTrialSigil(): void;
  /** The favour den is broken: the islander's lost item lies in the rubble. */
  revealFavourItem(): void;
  trialAlreadyDone(): boolean;
  favourDenCleared(): boolean;
}

interface Monster {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
  home: { x: number; y: number };
  state: "idle" | "chase" | "windup" | "lunge" | "rest";
  stateMs: number;
  vx: number;
  vy: number;
  wanderAngle: number;
  flashMs: number;
  /** Which den it came from (-1 for wild roamers and trial spawns). */
  den: number;
}

interface Den {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  spawnMs: number;
  broken: boolean;
}

interface Wisp {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  home: { x: number; y: number };
  caught: boolean;
  angle: number;
}

const MONSTER_NAME: Record<MonsterKind, string> = {
  crab: "TIDE CRAB",
  slime: "MAGMA SLIME",
  rat: "MARKET RAT",
  shardcrab: "SHARD CRAB",
  bogling: "BOGLING",
  hound: "IRON HOUND",
};

const AGGRO = 280;
const LEASH = 680;
const LUNGE_SPEED = 540;
const UPDATE_RANGE = 1500;
/** Monsters near one den at once. */
const PER_DEN = 3;
const TIDE_LOW_MS = 11000;
const TIDE_WARN_MS = 2600;
const TIDE_HIGH_MS = 7000;
const ERUPTION_MS = 22000;
const SPIKE_MS = 1500;

export class IslandEncounters {
  monsters: Monster[] = [];
  dens: Den[] = [];
  private trialSprites: Phaser.GameObjects.Image[] = [];
  /** Beacons lit, bells rung in order, wisps caught or cannons spiked. */
  trialStep = 0;
  trialDone = false;
  private bellsWrong = 0;
  private eruptionMs = 0;
  private ventTimer = 0;
  private vents: Array<{ x: number; y: number; hotMs: number; sprite: Phaser.GameObjects.Image }> = [];
  private wisps: Wisp[] = [];
  private spikeMs = 0;
  private spikeIndex = -1;
  private tideMs = 0;
  tide: "low" | "rising" | "high" = "low";
  private tideWater: Phaser.GameObjects.TileSprite[] = [];
  private tideHurtMs = 0;
  private kills = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: EncounterHost,
  ) {
    const layout = host.layout;
    layout.dens.forEach((at, i) => {
      const broken = i === 0 && host.favourDenCleared();
      const sprite = host.prop(`den_${layout.monster}${broken ? "_broken" : ""}`, at.x, at.y + 36, "shadow_l");
      const maxHp = 60 + host.tier * 25;
      this.dens.push({ sprite, x: at.x, y: at.y, hp: broken ? 0 : maxHp, maxHp, spawnMs: 1500 + i * 700, broken });
      if (!broken) for (let k = 0; k < 2; k += 1) this.spawnMonster(at.x + (k ? 60 : -60), at.y + 50, i);
    });
    // Roamers out in the wilds, away from the landing.
    let roam = 3 + host.tier * 2;
    for (let tries = 0; roam > 0 && tries < 200; tries += 1) {
      const area = layout.wilds[tries % layout.wilds.length]!;
      const x = area.x + 60 + ((tries * 977) % Math.max(1, area.w - 120));
      const y = area.y + 60 + ((tries * 613) % Math.max(1, area.h - 120));
      if (Math.hypot(x - layout.spawn.x, y - layout.spawn.y) < 900) continue;
      if (!this.walkable(x, y)) continue;
      this.spawnMonster(x, y, -1);
      roam -= 1;
    }
    this.buildTrial();
  }

  // ---------------------------------------------------------------- trial setup

  private buildTrial(): void {
    const { trial } = this.host.layout;
    const done = this.host.trialAlreadyDone();
    this.trialDone = done;
    if (trial.kind === "beacons") {
      for (const p of trial.points) this.trialSprites.push(this.host.prop(done ? "beacon_lit" : "beacon_dark", p.x, p.y + 48, "shadow_s"));
      if (done) this.trialStep = trial.points.length;
    } else if (trial.kind === "bells") {
      trial.points.forEach((p, i) => {
        this.trialSprites.push(this.host.prop(done ? "bell_rung" : "bell", p.x, p.y + 45, "shadow_m"));
        this.label(p.x, p.y - 58, ["EAST", "SOUTH", "WEST", "NORTH"][i] ?? "");
      });
    } else if (trial.kind === "altar") {
      this.trialSprites.push(this.host.prop(done ? "altar_awake" : "altar", trial.target.x, trial.target.y + 40, "shadow_l"));
      for (const p of trial.points) {
        const sprite = this.scene.add.image(p.x, p.y, WORLD, "vent").setScale(3).setDepth(4);
        this.vents.push({ x: p.x, y: p.y, hotMs: 0, sprite });
      }
    } else if (trial.kind === "tides") {
      for (const f of trial.flats) {
        const water = this.scene.add
          .tileSprite(f.x + f.w / 2, f.y + f.h / 2, f.w / 3, f.h / 3, WORLD, "glass-reef/water0")
          .setScale(3)
          .setDepth(3)
          .setAlpha(0);
        this.tideWater.push(water);
      }
      for (const p of this.host.layout.trial.points) this.host.prop("rail_post", p.x, p.y + 18);
      this.label(trial.target.x, trial.target.y - 70, "SANDBAR");
      // The sandbar sigil is there from the start; reaching it in time is the trial.
      if (!done) this.host.revealTrialSigil();
      this.trialDone = true;
    } else if (trial.kind === "wisps") {
      if (!done) {
        for (const p of trial.points) {
          const sprite = this.scene.add.image(p.x, p.y, WORLD, "wisp0").setScale(3).setDepth(36);
          sprite.setBlendMode(Phaser.BlendModes.ADD);
          this.wisps.push({ sprite, x: p.x, y: p.y, home: { ...p }, caught: false, angle: 0 });
        }
      } else this.trialStep = 3;
    } else if (trial.kind === "sabotage") {
      for (const p of trial.points) this.trialSprites.push(this.host.prop(done ? "cannon_spiked" : "cannon", p.x, p.y + 30, "shadow_m"));
      if (done) this.trialStep = trial.points.length;
    }
  }

  private label(x: number, y: number, text: string): void {
    this.scene.add
      .text(x, y, text, { fontFamily: "Pixelify Sans, monospace", fontSize: "16px", fontStyle: "bold", color: "#fde047", stroke: "#09101a", strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(30);
  }

  // ---------------------------------------------------------------- monsters

  private walkable(x: number, y: number): boolean {
    const moved = slideMove(this.host.layout, x, y, x, y, 14, this.host.gateOpen);
    return moved.x === x && moved.y === y && !this.host.layout.colliders.some((r) => rectContains(r, x, y, 16));
  }

  spawnMonster(x: number, y: number, den: number): Monster | null {
    if (!this.walkable(x, y)) {
      // Try a few spots around the asked-for one.
      let found = false;
      for (let i = 0; i < 8 && !found; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const nx = x + Math.cos(a) * 70;
        const ny = y + Math.sin(a) * 70;
        if (this.walkable(nx, ny)) {
          x = nx;
          y = ny;
          found = true;
        }
      }
      if (!found) return null;
    }
    const kind = this.host.layout.monster;
    const sprite = this.scene.add.image(x, y, WORLD, `mon_${kind}_0`).setScale(3).setDepth(depthAt(y + 27));
    const monster: Monster = {
      sprite,
      x,
      y,
      hp: 20 + this.host.tier * 12,
      home: { x, y },
      state: "idle",
      stateMs: 0,
      vx: 0,
      vy: 0,
      wanderAngle: (x * 13 + y * 7) % 6.28,
      flashMs: 0,
      den,
    };
    this.monsters.push(monster);
    return monster;
  }

  /** Sword or Echo Art damage around a point. Returns how many things were hit. */
  strike(x: number, y: number, face: { x: number; y: number } | null, range: number, damage: number): number {
    let hits = 0;
    for (const m of this.monsters) {
      const dx = m.x - x;
      const dy = m.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > range) continue;
      // The sword only reaches in front of the captain.
      if (face && dist > 20 && (dx * face.x + dy * face.y) / dist < 0.2) continue;
      m.hp -= damage;
      m.flashMs = 140;
      const push = 34 / Math.max(1, dist);
      const moved = slideMove(this.host.layout, m.x, m.y, m.x + dx * push, m.y + dy * push, 14, this.host.gateOpen);
      m.x = moved.x;
      m.y = moved.y;
      if (m.state === "windup" || m.state === "lunge") {
        m.state = "rest";
        m.stateMs = 500;
      }
      this.host.floatDamage(m.x, m.y - 30, damage);
      hits += 1;
    }
    for (let i = 0; i < this.dens.length; i += 1) {
      const den = this.dens[i]!;
      if (den.broken || Math.hypot(den.x - x, den.y - y) > range + 40) continue;
      den.hp -= damage;
      den.sprite.setTint(0xffffff);
      this.scene.time.delayedCall(90, () => den.sprite.clearTint());
      this.host.floatDamage(den.x, den.y - 40, damage);
      hits += 1;
      if (den.hp <= 0) this.breakDen(i);
    }
    this.removeDead();
    return hits;
  }

  private breakDen(i: number): void {
    const den = this.dens[i]!;
    den.broken = true;
    den.sprite.setFrame(`den_${this.host.layout.monster}_broken`);
    this.scene.cameras.main.shake(120, 0.006);
    soundEngine.sfx("chest");
    this.host.spawnDrop(den.x + 30, den.y + 40, 30 + this.host.tier * 10);
    if (i === 0) {
      this.host.revealFavourItem();
      this.host.showPopup("SOMETHING IN THE RUBBLE…", 1800);
    } else this.host.showPopup("DEN DESTROYED", 1400);
  }

  private removeDead(): void {
    this.monsters = this.monsters.filter((m) => {
      if (m.hp > 0) return true;
      m.sprite.destroy();
      this.kills += 1;
      this.host.chargeArts();
      this.host.spawnDrop(m.x, m.y, 6 + this.host.tier * 2);
      if ((this.kills * 7) % 5 === 0) this.host.healHeart();
      return false;
    });
  }

  private updateMonsters(dt: number): void {
    const p = this.host.playerPos();
    const s = dt / 1000;
    const speed = 165 + this.host.tier * 15;
    const kind = this.host.layout.monster;
    const t = this.scene.time.now;
    for (const m of this.monsters) {
      m.flashMs = Math.max(0, m.flashMs - dt);
      m.stateMs = Math.max(0, m.stateMs - dt);
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist > UPDATE_RANGE) {
        m.sprite.setVisible(false);
        continue;
      }
      m.sprite.setVisible(true);
      const fromHome = Math.hypot(m.x - m.home.x, m.y - m.home.y);
      let mx = 0;
      let my = 0;
      if (m.state === "idle") {
        if (dist < AGGRO) m.state = "chase";
        else {
          m.wanderAngle += (Math.sin(t / 900 + m.home.x) * 1.4) * s;
          const back = fromHome > 160 ? Math.atan2(m.home.y - m.y, m.home.x - m.x) : m.wanderAngle;
          mx = Math.cos(back) * speed * 0.3;
          my = Math.sin(back) * speed * 0.3;
        }
      } else if (m.state === "chase") {
        if (dist > LEASH || fromHome > LEASH * 1.4) m.state = "idle";
        else if (dist < 92) {
          m.state = "windup";
          m.stateMs = 420;
          m.vx = (dx / Math.max(1, dist)) * LUNGE_SPEED;
          m.vy = (dy / Math.max(1, dist)) * LUNGE_SPEED;
        } else {
          mx = (dx / dist) * speed;
          my = (dy / dist) * speed;
        }
      } else if (m.state === "windup") {
        if (m.stateMs <= 0) {
          m.state = "lunge";
          m.stateMs = 230;
        }
      } else if (m.state === "lunge") {
        mx = m.vx;
        my = m.vy;
        if (dist < 34 && !this.host.dashing()) {
          this.host.hurtPlayer(1);
          m.state = "rest";
          m.stateMs = 800;
        } else if (m.stateMs <= 0) {
          m.state = "rest";
          m.stateMs = 700;
        }
      } else if (m.stateMs <= 0) m.state = "chase";
      if (mx || my) {
        const moved = slideMove(this.host.layout, m.x, m.y, m.x + mx * s, m.y + my * s, 14, this.host.gateOpen);
        m.x = moved.x;
        m.y = moved.y;
      }
      m.sprite.setPosition(m.x, m.y - (m.state === "lunge" ? 6 : 0));
      m.sprite.setFrame(`mon_${kind}_${Math.floor(t / (m.state === "chase" ? 140 : 260)) % 2}`);
      // Rats and hounds are drawn side-on facing right; crabs and slimes look the same both ways.
      m.sprite.setFlipX((kind === "rat" || kind === "hound") && dx < 0);
      m.sprite.setDepth(depthAt(m.y + 27));
      if (m.flashMs > 0) m.sprite.setTint(0xffffff);
      else if (m.state === "windup") m.sprite.setTint(0xff6b6b);
      else m.sprite.clearTint();
    }
    // Living dens keep their monsters topped up while the captain is near.
    this.dens.forEach((den, i) => {
      if (den.broken) return;
      if (Math.hypot(den.x - p.x, den.y - p.y) > 900) return;
      den.spawnMs -= dt;
      if (den.spawnMs > 0) return;
      den.spawnMs = 6000 - this.host.tier * 600;
      if (this.monsters.filter((m) => m.den === i).length < PER_DEN) {
        const m = this.spawnMonster(den.x, den.y + 50, i);
        if (m) m.state = "chase";
      }
    });
  }

  // ---------------------------------------------------------------- trials

  /** The interact prompt for a trial thing within reach, if any. */
  prompt(): string | null {
    const p = this.host.playerPos();
    const near = (q: { x: number; y: number }, r = 74) => Math.hypot(q.x - p.x, q.y - p.y) < r;
    const { trial } = this.host.layout;
    if (this.trialDone) return null;
    if (trial.kind === "beacons") {
      const i = trial.points.findIndex((q, k) => near(q) && this.trialSprites[k]?.frame.name === "beacon_dark");
      if (i >= 0) return "LIGHT BEACON";
    } else if (trial.kind === "bells") {
      if (trial.points.some((q) => near(q))) return "RING BELL";
    } else if (trial.kind === "altar") {
      if (this.eruptionMs <= 0 && near(trial.target, 90)) return "OFFER AT ALTAR";
    } else if (trial.kind === "sabotage") {
      const i = trial.points.findIndex((q, k) => near(q, 70) && this.trialSprites[k]?.frame.name === "cannon");
      if (i >= 0) return this.spikeIndex === i ? "SPIKING…" : "SPIKE CANNON";
    }
    return null;
  }

  interact(prompt: string): boolean {
    const p = this.host.playerPos();
    const { trial } = this.host.layout;
    const nearest = () => {
      let best = -1;
      let bestD = Infinity;
      trial.points.forEach((q, i) => {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return best;
    };
    if (prompt === "LIGHT BEACON") {
      const i = nearest();
      const sprite = this.trialSprites[i];
      if (!sprite) return true;
      sprite.setFrame("beacon_lit");
      this.host.glow(trial.points[i]!.x, trial.points[i]!.y - 20, 0xffb03a, `beacon${i}`);
      soundEngine.sfx("cinder");
      this.trialStep += 1;
      // The light wakes the tide crabs.
      for (let k = 0; k < 2 + this.host.tier; k += 1) {
        const m = this.spawnMonster(trial.points[i]!.x + (k - 1) * 90, trial.points[i]!.y + 110, -1);
        if (m) m.state = "chase";
      }
      if (this.trialStep >= trial.points.length) this.complete("THE LIGHTHOUSE SHOWS THE WAY");
      else this.host.showPopup(`BEACON ${this.trialStep}/${trial.points.length} · CRABS!`, 1600);
      return true;
    }
    if (prompt === "RING BELL") {
      const i = nearest();
      const sprite = this.trialSprites[i];
      soundEngine.ambient("bell", 4);
      if (i === this.trialStep) {
        sprite?.setFrame("bell_rung");
        this.trialStep += 1;
        if (this.trialStep >= trial.points.length) this.complete("THE OLD BELLS ANSWER");
        else this.host.showPopup(`BELL ${this.trialStep}/${trial.points.length}`, 1200);
      } else if (sprite?.frame.name !== "bell_rung") {
        this.trialStep = 0;
        this.bellsWrong += 1;
        for (const s of this.trialSprites) s.setFrame("bell");
        this.host.showPopup("WRONG BELL! THE RATS COME", 1600);
        for (let k = 0; k < 3; k += 1) {
          const m = this.spawnMonster(p.x + Math.cos(k * 2.1) * 220, p.y + Math.sin(k * 2.1) * 180, -1);
          if (m) m.state = "chase";
        }
      }
      return true;
    }
    if (prompt === "OFFER AT ALTAR") {
      this.eruptionMs = ERUPTION_MS;
      this.trialSprites[0]?.setFrame("altar_awake");
      this.scene.cameras.main.shake(300, 0.006);
      soundEngine.ambient("rumble", 3);
      this.host.showPopup("THE CALDERA WAKES · SURVIVE!", 1800);
      return true;
    }
    if (prompt === "SPIKE CANNON") {
      this.spikeIndex = nearest();
      this.spikeMs = SPIKE_MS;
      return true;
    }
    return prompt === "SPIKING…";
  }

  private complete(text: string): void {
    this.trialDone = true;
    this.trialStep = Math.max(this.trialStep, this.host.layout.trial.points.length);
    soundEngine.sfx("victory");
    this.host.showPopup(text, 2200);
    this.host.revealTrialSigil();
  }

  private updateAltar(dt: number): void {
    const p = this.host.playerPos();
    const target = this.host.layout.trial.target;
    const near = Math.hypot(p.x - target.x, p.y - target.y) < 900;
    if (!near && this.eruptionMs <= 0) return;
    this.ventTimer -= dt;
    const erupting = this.eruptionMs > 0;
    if (erupting) {
      this.eruptionMs -= dt;
      if (Math.hypot(p.x - target.x, p.y - target.y) > 800) {
        this.eruptionMs = 0;
        this.trialSprites[0]?.setFrame("altar");
        this.host.showPopup("THE CALDERA COOLS · TRY AGAIN", 1800);
      } else if (this.eruptionMs <= 0) {
        this.complete("THE CALDERA GIVES UP ITS SIGIL");
      } else if (Math.floor(this.eruptionMs / 4000) !== Math.floor((this.eruptionMs + dt) / 4000)) {
        const m = this.spawnMonster(target.x + (Math.random() - 0.5) * 300, target.y + 160, -1);
        if (m) m.state = "chase";
        this.host.showPopup(`HOLD ON · ${Math.ceil(this.eruptionMs / 1000)}s`, 1000);
      }
    }
    if (this.ventTimer <= 0) {
      this.ventTimer = erupting ? 1300 : 3800;
      const count = erupting ? 3 : 1;
      for (let k = 0; k < count; k += 1) {
        const vent = this.vents[Math.floor(Math.random() * this.vents.length)];
        if (vent && vent.hotMs <= 0) vent.hotMs = 900;
      }
      // During the eruption one vent opens right under the captain.
      if (erupting) {
        const closest = [...this.vents].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        if (closest && closest.hotMs <= 0) closest.hotMs = 900;
      }
    }
    for (const vent of this.vents) {
      if (vent.hotMs <= 0) continue;
      const before = vent.hotMs;
      vent.hotMs -= dt;
      vent.sprite.setFrame("vent_hot").setScale(3 + (1 - vent.hotMs / 900) * 1.2);
      if (before > 0 && vent.hotMs <= 0) {
        vent.sprite.setFrame("vent").setScale(3);
        const burst = this.scene.add.image(vent.x, vent.y - 20, "soft_particle").setTint(0xff7a2e).setScale(4).setDepth(35);
        burst.setBlendMode(Phaser.BlendModes.ADD);
        this.scene.tweens.add({ targets: burst, alpha: 0, scale: 7, y: vent.y - 90, duration: 500, onComplete: () => burst.destroy() });
        if (Math.hypot(p.x - vent.x, p.y - vent.y) < 90 && !this.host.dashing()) this.host.hurtPlayer(1);
      }
    }
  }

  private updateTide(dt: number): void {
    const cycle = TIDE_LOW_MS + TIDE_WARN_MS + TIDE_HIGH_MS;
    this.tideMs = (this.tideMs + dt) % cycle;
    const prev = this.tide;
    this.tide = this.tideMs < TIDE_LOW_MS ? "low" : this.tideMs < TIDE_LOW_MS + TIDE_WARN_MS ? "rising" : "high";
    const alpha =
      this.tide === "low" ? 0 : this.tide === "rising" ? ((this.tideMs - TIDE_LOW_MS) / TIDE_WARN_MS) * 0.6 : 0.85;
    for (const w of this.tideWater) {
      w.setAlpha(alpha);
      w.tilePositionX = Math.sin(this.scene.time.now / 900) * 4;
    }
    const p = this.host.playerPos();
    const onFlats = this.host.layout.trial.flats.some((f) => rectContains(f, p.x, p.y));
    if (prev !== this.tide && onFlats) {
      if (this.tide === "rising") this.host.showPopup("THE TIDE IS TURNING!", 1600);
      if (this.tide === "low") this.host.showPopup("LOW TIDE · GO!", 1200);
    }
    if (this.tide === "high" && onFlats) {
      this.tideHurtMs -= dt;
      if (this.tideHurtMs <= 0) {
        this.tideHurtMs = 1500;
        this.host.hurtPlayer(1);
      }
    } else this.tideHurtMs = 400;
    // Shard crabs scuttle out onto the flats at low tide.
    if (this.tide === "low" && prev !== "low") {
      const f = this.host.layout.trial.flats[0];
      if (f && Math.abs(p.x - (f.x + f.w / 2)) < 1600 && this.monsters.filter((m) => m.den === -2).length < 4) {
        for (let k = 0; k < 2; k += 1) {
          const m = this.spawnMonster(f.x + 200 + Math.random() * (f.w - 400), f.y + f.h / 2, -2);
          if (m) m.den = -2;
        }
      }
    }
  }

  /** On the tide flats at high tide: the captain wades at half speed. */
  slowAt(x: number, y: number): number {
    if (this.host.layout.trial.kind !== "tides" || this.tide !== "high") return 1;
    return this.host.layout.trial.flats.some((f) => rectContains(f, x, y)) ? 0.55 : 1;
  }

  private updateWisps(dt: number): void {
    const p = this.host.playerPos();
    const s = dt / 1000;
    const t = this.scene.time.now;
    for (const w of this.wisps) {
      if (w.caught) continue;
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      const dist = Math.hypot(dx, dy);
      let vx: number;
      let vy: number;
      if (dist < 220) {
        // Flee, zig-zagging; a little slower than the captain walks.
        w.angle = Math.atan2(dy, dx) + Math.sin(t / 220 + w.home.x) * 0.9;
        vx = Math.cos(w.angle) * 250;
        vy = Math.sin(w.angle) * 250;
      } else {
        const back = Math.hypot(w.x - w.home.x, w.y - w.home.y) > 260;
        w.angle = back ? Math.atan2(w.home.y - w.y, w.home.x - w.x) : w.angle + s * 1.3;
        vx = Math.cos(w.angle) * 70;
        vy = Math.sin(w.angle) * 70;
      }
      const moved = slideMove(this.host.layout, w.x, w.y, w.x + vx * s, w.y + vy * s, 10, this.host.gateOpen);
      w.x = moved.x;
      w.y = moved.y;
      w.sprite.setPosition(w.x, w.y - 30 + Math.sin(t / 300 + w.home.y) * 6);
      w.sprite.setFrame(`wisp${Math.floor(t / 200) % 2}`);
      if (dist < 44) {
        w.caught = true;
        this.trialStep += 1;
        soundEngine.sfx("bottle");
        this.scene.tweens.add({ targets: w.sprite, scale: 6, alpha: 0, duration: 400, onComplete: () => w.sprite.destroy() });
        if (this.trialStep >= this.wisps.length) this.complete("THE WISPS GIVE BACK THE SEAL");
        else this.host.showPopup(`WISP ${this.trialStep}/${this.wisps.length}`, 1200);
      }
    }
  }

  private updateSpike(dt: number): void {
    if (this.spikeIndex < 0) return;
    const p = this.host.playerPos();
    const gun = this.host.layout.trial.points[this.spikeIndex]!;
    if (Math.hypot(p.x - gun.x, p.y - gun.y) > 80) {
      this.spikeIndex = -1;
      this.host.showPopup("SPIKING STOPPED", 900);
      return;
    }
    if (this.host.anyGuardSees(p.x, p.y)) {
      this.spikeIndex = -1;
      this.host.reportSeenCrime();
      this.host.showPopup("SPOTTED AT THE GUNS!", 1600);
      return;
    }
    this.spikeMs -= dt;
    this.host.showPopup(`SPIKING ${Math.min(99, Math.round((1 - this.spikeMs / SPIKE_MS) * 100))}%`, 300);
    if (this.spikeMs <= 0) {
      this.trialSprites[this.spikeIndex]?.setFrame("cannon_spiked");
      this.spikeIndex = -1;
      this.trialStep += 1;
      soundEngine.sfx("hit");
      if (this.trialStep >= this.host.layout.trial.points.length) this.complete("GUNS SILENT · THE VAULT OPENS");
      else this.host.showPopup(`CANNON ${this.trialStep}/${this.host.layout.trial.points.length} SPIKED`, 1400);
    }
  }

  update(dt: number): void {
    this.updateMonsters(dt);
    const kind = this.host.layout.trial.kind;
    if (kind === "altar") this.updateAltar(dt);
    if (kind === "tides") this.updateTide(dt);
    if (kind === "wisps" && !this.trialDone) this.updateWisps(dt);
    if (kind === "sabotage") this.updateSpike(dt);
  }

  /** Debug: finish one step of the trial (or the whole thing with "complete"). */
  debugStep(action: string): void {
    const { trial } = this.host.layout;
    if (action === "complete") {
      if (!this.trialDone) this.complete("TRIAL DONE");
      return;
    }
    if (action === "breakDens") {
      this.dens.forEach((d, i) => {
        if (!d.broken) {
          d.hp = 0;
          this.breakDen(i);
        }
      });
      return;
    }
    if (action === "clearMonsters") {
      for (const m of this.monsters) m.sprite.destroy();
      this.monsters = [];
      return;
    }
    if (trial.kind === "wisps") {
      const w = this.wisps.find((x) => !x.caught);
      if (w) {
        w.x = this.host.playerPos().x;
        w.y = this.host.playerPos().y;
      }
    }
  }

  inspect() {
    const { trial } = this.host.layout;
    return {
      trialKind: trial.kind,
      trialTitle: trial.title,
      trialStep: this.trialStep,
      trialNeed: trial.kind === "tides" ? 0 : trial.points.length,
      trialDone: this.trialDone,
      trialPoints: trial.points,
      trialTarget: trial.target,
      tide: this.tide,
      eruptionMs: Math.max(0, Math.round(this.eruptionMs)),
      monsters: this.monsters.length,
      monsterName: MONSTER_NAME[this.host.layout.monster],
      dens: this.dens.map((d) => ({ x: d.x, y: d.y, hp: Math.max(0, d.hp), broken: d.broken })),
      wisps: this.wisps.filter((w) => !w.caught).map((w) => ({ x: Math.round(w.x), y: Math.round(w.y) })),
    };
  }
}

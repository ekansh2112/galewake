// Galewake 2.5D prototype (Option 2): the game's own Phaser engine and art, with depth tricks only.
/* global Phaser */
const W = 1280, H = 720, S = 3; // same canvas size and art scale as the game

const $ = (id) => document.getElementById(id);
const hud = { hearts: 5, gold: 120, bounty: 0 };
function drawHud() {
  $("hearts").textContent = "♥".repeat(hud.hearts) + "♡".repeat(5 - hud.hearts);
  $("gold").textContent = `${hud.gold}g`;
  $("wanted").textContent = hud.bounty ? `Wanted ${hud.bounty}` : "No bounty";
}
let toastT = 0;
function toast(text, ms = 1800) { const t = $("toast"); t.textContent = text; t.style.opacity = 1; toastT = ms; }

// ---------- shared generated textures ----------
function canvasTex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
  return tex;
}
function makeGlow(scene) {
  canvasTex(scene, "glow", 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,0.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  canvasTex(scene, "cloud", 48, 22, (c) => {
    const puff = (x, y, r, col) => { c.fillStyle = col; for (let yy = -r; yy <= r; yy++) { const w = Math.round(Math.sqrt(r * r - yy * yy)); c.fillRect(x - w, y + yy, w * 2, 1); } };
    for (const [x, y, r] of [[12, 13, 7], [22, 10, 9], [34, 12, 8], [40, 15, 5]]) puff(x, y + 1, r, "#c9dbe6");
    for (const [x, y, r] of [[12, 12, 7], [22, 9, 9], [34, 11, 8], [40, 14, 5]]) puff(x, y, r, "#ffffff");
  });
  canvasTex(scene, "blob", 32, 16, (c) => {
    c.fillStyle = "#000"; c.beginPath(); c.ellipse(16, 8, 15, 7, 0, 0, Math.PI * 2); c.fill();
  });
}

// Sprite stacking: a ship drawn as 20 horizontal slices of a tiny voxel model.
// Stacked with a 1-pixel lift each, it turns and rolls like a 3D model while staying pixel art.
const SL_W = 14, SL_H = 26, SLICES = 20, SHIP_S = 4;
function makeShipSlices(scene, key, hull, hullDark, sail, flag) {
  const tex = canvasTex(scene, key, SL_W * SLICES, SL_H, (c) => {
    const px = (i, x, y, col) => { c.fillStyle = col; c.fillRect(i * SL_W + x, y, 1, 1); };
    const half = (y) => (y < 8 ? 0.8 + y * 0.72 : y > 22 ? 5.6 : 6.4);
    for (let i = 0; i < SLICES; i++) {
      for (let y = 0; y < SL_H; y++) {
        const hw = half(y);
        for (let x = 0; x < SL_W; x++) {
          const dx = Math.abs(x + 0.5 - 7);
          if (i <= 1 && dx < hw * 0.55) px(i, x, y, hullDark);
          else if (i >= 2 && i <= 4 && dx < hw * (0.8 + i * 0.05)) px(i, x, y, dx > hw * (0.8 + i * 0.05) - 1.2 ? hullDark : hull);
          else if (i === 5 && dx < hw) px(i, x, y, dx > hw - 1.1 ? "#c89058" : (y % 3 ? "#a87444" : "#96643a"));
          else if (i === 6 && dx < hw && dx > hw - 1.1) px(i, x, y, "#d9a066");
        }
      }
      if (i >= 6 && i <= 8) for (let y = 19; y < 25; y++) for (let x = 3; x < 11; x++) px(i, x, y, i === 8 ? hull : hullDark);
      if (i === 8) { px(i, 7, 25, "#ffe08a"); px(i, 6, 25, "#ffe08a"); }
      if (i === 4) { px(i, 0, 12, "#24262e"); px(i, 13, 12, "#24262e"); px(i, 0, 16, "#24262e"); px(i, 13, 16, "#24262e"); }
      if (i >= 6 && i <= 18) px(i, 7, 12, "#4a2e18");
      if (i >= 9 && i <= 17) {
        const top = i >= 15;
        const x0 = top ? 4 : 1, x1 = top ? 10 : 13;
        for (let x = x0; x <= x1; x++) {
          const u = (x - 7) / ((x1 - x0) / 2 + 0.5);
          const y = 12 - Math.round(2.2 * (1 - u * u));
          px(i, x, y, i === 9 || i === 14 || i === 17 ? "#d8d2c2" : sail);
        }
      }
      if (i === 19) { px(i, 7, 12, flag); px(i, 8, 12, flag); px(i, 8, 13, flag); px(i, 9, 13, flag); }
    }
  });
  for (let i = 0; i < SLICES; i++) if (!tex.has(String(i))) tex.add(String(i), 0, i * SL_W, 0, SL_W, SL_H);
}
function stackedShip(scene, key) {
  const shadow = scene.add.image(0, 0, "blob").setAlpha(0.28).setScale(2, 3.4);
  const layers = Array.from({ length: SLICES }, (_, i) => scene.add.image(0, 0, key, String(i)).setScale(SHIP_S));
  const lamp = scene.add.image(0, 0, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc860).setAlpha(0);
  return { shadow, layers, lamp, x: 0, y: 0, rot: 0, speed: 0, turn: 0, sink: 0 };
}
function poseShip(ship, t, night) {
  const bob = Math.sin(t * 2.1 + ship.x * 0.01) * 2.5;
  const roll = Math.sin(t * 1.6 + ship.y * 0.01) * 0.35 - ship.turn * 0.6 + ship.sink * 2;
  const fx = Math.sin(ship.rot), fy = -Math.cos(ship.rot);
  const base = 0;
  ship.layers.forEach((l, i) => {
    const lift = i * SHIP_S * (1 - ship.sink) - ship.sink * 30 + bob * (i / SLICES);
    // roll leans the top of the stack sideways, perpendicular to the heading
    l.setPosition(ship.x + -fy * roll * i * 0.9, ship.y - lift + fx * roll * i * 0.0 + base);
    l.setRotation(ship.rot);
    l.setDepth(ship.y + i * 0.01 + 1000);
    l.setVisible(ship.sink < 0.98 || i < 4);
    l.setAlpha(1 - ship.sink * 0.8);
  });
  ship.shadow.setPosition(ship.x + 10, ship.y + 14).setRotation(ship.rot).setDepth(ship.y + 999);
  const sx = ship.x - fx * 44, sy = ship.y - fy * 44;
  ship.lamp.setPosition(sx, sy - 26).setDepth(9100).setAlpha(night * 0.9).setScale(1.4 + Math.sin(t * 6) * 0.08);
}

// ---------- day and night shared by both scenes ----------
function dayNight(t, cycle = 80) {
  const ph = (t / cycle + 0.1) % 1;
  const sunH = Math.sin(ph * Math.PI * 2);
  const night = Phaser.Math.Clamp(-sunH * 2 + 0.25, 0, 1);
  const dusk = Phaser.Math.Clamp(1 - Math.abs(sunH) * 3, 0, 1);
  return { night, dusk, sunH, label: sunH > 0.25 ? "Day" : sunH > -0.15 ? (Math.cos(ph * Math.PI * 2) < 0 ? "Dusk" : "Dawn") : "Night" };
}
function makeTint(scene) {
  const tint = scene.add.rectangle(0, 0, W, H, 0x0b1836, 1).setAlpha(0).setOrigin(0).setScrollFactor(0).setDepth(9000);
  const warm = scene.add.rectangle(0, 0, W, H, 0xff8a4a, 1).setAlpha(0).setOrigin(0).setScrollFactor(0).setDepth(9001).setBlendMode(Phaser.BlendModes.ADD);
  return (dn) => { tint.setAlpha(dn.night * 0.62); warm.setAlpha(dn.dusk * 0.12); };
}

// ---------- input: touch and hold anywhere, the captain or ship heads that way ----------
function bindInput(scene) {
  const input = { down: false, x: 0, y: 0, held: 0 };
  scene.input.on("pointerdown", (p) => { input.down = true; input.x = p.worldX; input.y = p.worldY; input.sx = p.x; input.sy = p.y; hideHint(); });
  scene.input.on("pointermove", (p) => { if (input.down) { input.sx = p.x; input.sy = p.y; } });
  scene.input.on("pointerup", () => { input.down = false; });
  const keys = scene.input.keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE");
  input.dir = (from) => {
    let dx = 0, dy = 0;
    if (input.down) {
      const cam = scene.cameras.main;
      const p = cam.getWorldPoint(input.sx, input.sy);
      dx = p.x - from.x; dy = p.y - from.y;
      if (Math.hypot(dx, dy) < 24) { dx = 0; dy = 0; }
    }
    if (keys.A.isDown || keys.LEFT.isDown) dx -= 100;
    if (keys.D.isDown || keys.RIGHT.isDown) dx += 100;
    if (keys.W.isDown || keys.UP.isDown) dy -= 100;
    if (keys.S.isDown || keys.DOWN.isDown) dy += 100;
    return { dx, dy, any: dx || dy, key: keys.A.isDown || keys.D.isDown || keys.W.isDown || keys.S.isDown || keys.UP.isDown || keys.DOWN.isDown || keys.LEFT.isDown || keys.RIGHT.isDown };
  };
  input.keys = keys;
  return input;
}
let hinted = false;
function hideHint() { if (!hinted) { hinted = true; setTimeout(() => ($("hint").style.opacity = 0), 2500); } }

// ============================== SEA ==============================
class Sea extends Phaser.Scene {
  constructor() { super("sea"); }
  preload() {
    this.load.atlas("sea", "sea.png", "sea.json");
    this.load.atlas("world", "world.png", "world.json");
  }
  create() {
    makeGlow(this);
    makeShipSlices(this, "ship_p", "#7a4a28", "#5d3a20", "#f3efe4", "#d63a46");
    makeShipSlices(this, "ship_m", "#2f4f7f", "#22385c", "#e8eef8", "#3f7fd6");
    this.t = 0;
    const cam = this.cameras.main;
    cam.setBounds(0, 0, 6000, 6000);
    // Two ocean layers: the deep one scrolls slower than the surface, so the water has depth.
    this.deep = this.add.tileSprite(0, 0, W + 192, H + 192, "sea", "ocean").setOrigin(0).setScrollFactor(0).setScale(S).setDepth(-20).setTint(0x7fa8c8);
    this.surf = this.add.tileSprite(0, 0, W + 192, H + 192, "sea", "ocean_glint").setOrigin(0).setScrollFactor(0).setScale(S).setDepth(-19).setAlpha(0.55);
    // Islands: the game's island art, stacked into a raised block with darker cliff layers.
    this.islands = [
      { id: "island_lantern-quay", name: "Lantern Quay", x: 3000, y: 2500 },
      { id: "island_cinder-shoals", name: "Cinder Shoals", x: 3900, y: 1900 },
      { id: "island_glassreef", name: "Glassreef", x: 2100, y: 1700 },
    ];
    for (const isl of this.islands) {
      const fr = this.textures.getFrame("sea", isl.id);
      isl.r = fr.width * S * 0.32;
      this.add.image(isl.x + 26, isl.y + 34, "blob").setScale(fr.width * S / 30, fr.height * S / 16).setAlpha(0.22).setDepth(isl.y - 3);
      for (let k = 0; k < 9; k++) {
        const shade = Math.round(60 + k * 16);
        this.add.image(isl.x, isl.y + (8 - k) * 5, "sea", isl.id).setScale(S).setDepth(isl.y + k * 0.01).setTint(k === 8 ? 0xffffff : Phaser.Display.Color.GetColor(shade, shade * 0.88, shade * 0.78));
      }
      const lamp = this.add.image(isl.x + 40, isl.y - 70, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a).setScale(3).setAlpha(0).setDepth(9100);
      isl.lamp = lamp;
    }
    // Clouds float above everything and drift faster than the sea (higher layer); their shadows sit on the water.
    this.clouds = Array.from({ length: 7 }, (_, k) => {
      const x = 2000 + k * 420, y = 1600 + (k % 3) * 500;
      const sh = this.add.image(x, y, "blob").setScale(7, 4.5).setAlpha(0.13).setDepth(4000);
      const c = this.add.image(x, y, "cloud").setScale(5).setAlpha(0.92).setDepth(8000);
      return { c, sh, x, y };
    });
    this.gulls = Array.from({ length: 3 }, (_, k) => ({
      g: this.add.image(0, 0, "world", "gull0").setScale(S).setDepth(8500).setScrollFactor(1.15),
      sh: this.add.image(0, 0, "blob").setScale(0.6, 0.4).setAlpha(0.25).setDepth(4001),
      ph: k * 2.1,
    }));
    this.player = stackedShip(this, "ship_p");
    Object.assign(this.player, { x: 3000, y: 2950, rot: 0 });
    this.marine = stackedShip(this, "ship_m");
    Object.assign(this.marine, { x: 3500, y: 2700, rot: 1, hp: 3, reload: 2, home: { x: 3500, y: 2700 } });
    this.foam = [];
    this.balls = [];
    this.crates = [];
    for (let k = 0; k < 6; k++) this.spawnCrate();
    cam.startFollow(this.player.layers[8], true, 0.12, 0.12);
    this.input2 = bindInput(this);
    this.tint = makeTint(this);
    this.input2.keys.SPACE.on("down", () => this.fire());
    $("fire").onpointerdown = (e) => { e.stopPropagation(); this.fire(); };
    this.reload = 0;
  }
  spawnCrate() {
    const a = Math.random() * Math.PI * 2, d = 300 + Math.random() * 600;
    const x = this.player ? this.player.x + Math.cos(a) * d : 3000 + Math.cos(a) * d;
    const y = this.player ? this.player.y + Math.sin(a) * d : 2900 + Math.sin(a) * d;
    if (this.islands.some((i) => Math.hypot(x - i.x, y - i.y) < i.r + 80)) return;
    const img = this.add.image(x, y, "sea", Math.random() < 0.5 ? "crate_float0" : "bottle_float0").setScale(S).setDepth(y);
    this.crates.push({ img, x, y, ph: Math.random() * 6 });
  }
  fire() {
    const m = this.marine;
    if (this.reload > 0 || m.sink || Math.hypot(m.x - this.player.x, m.y - this.player.y) > 520) return;
    this.reload = 0.9;
    this.shoot(this.player, m.x + Math.sin(m.rot) * m.speed * 0.5, m.y - Math.cos(m.rot) * m.speed * 0.5, "player");
  }
  shoot(from, tx, ty, owner) {
    const ball = this.add.image(from.x, from.y, "blob").setTint(0x24262e).setScale(0.35, 0.7).setDepth(9500);
    const shadow = this.add.image(from.x, from.y, "blob").setScale(0.3, 0.2).setAlpha(0.35).setDepth(4002);
    const time = Math.min(1.5, 0.5 + Math.hypot(tx - from.x, ty - from.y) / 500);
    this.balls.push({ ball, shadow, sx: from.x, sy: from.y, tx, ty, u: 0, time, owner });
  }
  splash(x, y) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const f = this.add.image(x, y, "sea", `foam${k % 3}`).setScale(S).setDepth(y + 1);
      this.tweens.add({ targets: f, x: x + Math.cos(a) * 46, y: y + Math.sin(a) * 30 - 10, alpha: 0, duration: 650, onComplete: () => f.destroy() });
    }
  }
  steer(s, tx, ty, max, dt, acc = 3) {
    const want = Math.atan2(tx - s.x, -(ty - s.y));
    const diff = Phaser.Math.Angle.Wrap(want - s.rot);
    const turn = Phaser.Math.Clamp(diff * 3, -1.8, 1.8) * dt;
    s.rot += turn; s.turn = turn / dt;
    s.speed += (max - s.speed) * Math.min(1, acc * dt);
  }
  move(s, dt) {
    s.x += Math.sin(s.rot) * s.speed * dt;
    s.y -= Math.cos(s.rot) * s.speed * dt;
    for (const i of this.islands) {
      const d = Math.hypot(s.x - i.x, (s.y - i.y) * 1.3);
      if (d < i.r + 30) { const k = (i.r + 30) / d; s.x = i.x + (s.x - i.x) * k; s.y = i.y + (s.y - i.y) * k; s.speed *= 0.9; }
    }
  }
  update(_, dms) {
    const dt = Math.min(0.05, dms / 1000);
    this.t += dt;
    const t = this.t;
    const dn = dayNight(t);
    const p = this.player, m = this.marine, inp = this.input2;
    if (inp.down) inp.held += dt; else inp.held = 0;
    const d = inp.dir(p);
    if (d.any) this.steer(p, p.x + d.dx, p.y + d.dy, inp.held > 0.6 || d.key ? 330 : 210, dt);
    else { p.speed += (110 - p.speed) * Math.min(1, dt); p.turn *= 0.9; }
    this.move(p, dt);

    const md = Math.hypot(m.x - p.x, m.y - p.y);
    if (m.sink) {
      m.sink = Math.min(1, m.sink + dt * 0.4);
      m.respawn -= dt;
      if (m.respawn <= 0) Object.assign(m, { sink: 0, hp: 3, x: p.x + 900, y: p.y - 600, speed: 0 });
    } else if (md < 700) {
      this.steer(m, p.x, p.y, 245, dt, 1.5);
      m.reload -= dt;
      if (m.reload <= 0 && md < 460) { m.reload = 2.4; this.shoot(m, p.x + Math.sin(p.rot) * p.speed * 0.9, p.y - Math.cos(p.rot) * p.speed * 0.9, "marine"); }
    } else { const a = t * 0.2; this.steer(m, m.home.x + Math.cos(a) * 400, m.home.y + Math.sin(a) * 300, 120, dt, 1); }
    if (!m.sink) this.move(m, dt);
    poseShip(p, t, dn.night);
    poseShip(m, t, dn.night);
    $("fire").style.display = md < 520 && !m.sink ? "block" : "none";
    this.reload -= dt;

    for (let b = this.balls.length - 1; b >= 0; b--) {
      const o = this.balls[b];
      o.u = Math.min(1, o.u + dt / o.time);
      const gx = o.sx + (o.tx - o.sx) * o.u, gy = o.sy + (o.ty - o.sy) * o.u;
      const lift = Math.sin(o.u * Math.PI) * 120 + 30 * (1 - o.u);
      o.shadow.setPosition(gx, gy).setScale(0.3 + lift / 600, 0.2 + lift / 900);
      o.ball.setPosition(gx, gy - lift);
      if (o.u >= 1) {
        o.ball.destroy(); o.shadow.destroy(); this.balls.splice(b, 1);
        this.splash(o.tx, o.ty);
        const target = o.owner === "marine" ? p : m;
        if (Math.hypot(target.x - o.tx, target.y - o.ty) < 46) {
          if (o.owner === "marine") {
            hud.hearts -= 1; this.cameras.main.shake(250, 0.008); this.cameras.main.flash(150, 255, 255, 255);
            if (hud.hearts <= 0) { hud.hearts = 5; hud.gold = Math.max(0, hud.gold - 40); Object.assign(p, { x: 3000, y: 2950, speed: 0 }); toast("Sunk! Towed back to Lantern Quay (-40g)", 2400); }
          } else {
            m.hp -= 1;
            if (m.hp <= 0) { m.sink = 0.01; m.respawn = 12; hud.bounty += 120; hud.gold += 60; toast("Armada sloop sunk · bounty +120"); }
            else toast(`Hit! ${m.hp} more`, 900);
          }
          drawHud();
        }
      }
    }

    // wake: foam frames peel off the stern
    this.wakeT = (this.wakeT || 0) - dt;
    if (this.wakeT <= 0) {
      this.wakeT = 0.07;
      for (const s of [p, m]) {
        if (s.speed < 60 || s.sink) continue;
        const bx = s.x - Math.sin(s.rot) * 34, by = s.y + Math.cos(s.rot) * 34;
        for (const side of [-1, 1]) {
          const f = this.add.image(bx + Math.cos(s.rot) * side * 10, by + Math.sin(s.rot) * side * 10, "sea", `foam${Math.floor(Math.random() * 3)}`).setScale(S).setDepth(by - 40).setAlpha(0.85);
          this.tweens.add({ targets: f, x: f.x + Math.cos(s.rot) * side * 26, y: f.y + Math.sin(s.rot) * side * 26, alpha: 0, scale: S * 1.6, duration: 1200, onComplete: () => f.destroy() });
        }
      }
    }

    for (let c = this.crates.length - 1; c >= 0; c--) {
      const o = this.crates[c];
      o.img.setY(o.y + Math.sin(t * 2 + o.ph) * 4).setRotation(Math.sin(t * 1.3 + o.ph) * 0.15);
      const dd = Math.hypot(o.x - p.x, o.y - p.y);
      if (dd < 46) { o.img.destroy(); this.crates.splice(c, 1); hud.gold += 15; drawHud(); toast("+15g", 700); }
      else if (dd > 1600) { o.img.destroy(); this.crates.splice(c, 1); }
    }
    this.crateT = (this.crateT || 0) - dt;
    if (this.crateT <= 0 && this.crates.length < 7) { this.crateT = 3; this.spawnCrate(); }

    for (const c of this.clouds) {
      c.x += dt * 22;
      if (c.x - p.x > 1600) c.x -= 3200;
      // the cloud sits higher than its shadow: offset it away from the view centre (parallax)
      const ccx = this.cameras.main.midPoint.x, ccy = this.cameras.main.midPoint.y;
      c.sh.setPosition(c.x, c.y);
      c.c.setPosition(c.x + (c.x - ccx) * 0.28 - 40, c.y + (c.y - ccy) * 0.28 - 150);
    }
    this.gulls.forEach((g, k) => {
      const a = t * 0.4 + g.ph;
      const gx = p.x + Math.cos(a) * 260, gy = p.y - 120 + Math.sin(a) * 160;
      g.g.setPosition(gx, gy - 140).setFrame(Math.floor(t * 5 + k) % 2 ? "gull0" : "gull1").setFlipX(Math.sin(a) > 0);
      g.sh.setPosition(gx + 30, gy + 30);
    });
    for (const i of this.islands) i.lamp.setAlpha(dn.night * (0.75 + Math.sin(t * 5) * 0.08));
    this.tint(dn);
    $("clock").textContent = dn.label === "Night" ? "Night · rare loot, more danger" : dn.label === "Dusk" ? "Dusk · patrols light up" : dn.label;

    const cam = this.cameras.main;
    this.deep.setTilePosition((cam.scrollX * 0.82) / S + t * 2, (cam.scrollY * 0.82) / S);
    this.surf.setTilePosition(cam.scrollX / S - t * 3, cam.scrollY / S + t * 1.5);
    const q = this.islands[0];
    $("dock").style.display = Math.hypot(p.x - q.x, p.y - (q.y + 170)) < 140 ? "block" : "none";
    arrows(this.islands, p, cam);
  }
}
function arrows(list, p, cam) {
  const box = document.getElementById("game").getBoundingClientRect();
  const sc = box.width / W;
  list.forEach((i, n) => {
    let el = document.getElementById(`arrow${n}`);
    if (!el) {
      el = document.createElement("div"); el.id = `arrow${n}`; el.className = "arrow";
      el.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M3 2 L16 9 L3 16 L6 9 Z" fill="#ffd166" stroke="#3a2a00" stroke-width="1"/></svg> <span></span>';
      document.body.appendChild(el);
    }
    const sx = i.x - cam.scrollX, sy = i.y - cam.scrollY;
    if (sx > -40 && sx < W + 40 && sy > -40 && sy < H + 40) { el.style.display = "none"; return; }
    const ang = Math.atan2(i.y - p.y, i.x - p.x);
    const rx = W / 2 - 90, ry = H / 2 - 70;
    const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
    el.style.display = "block";
    el.style.left = `${box.left + (W / 2 + Math.cos(ang) * k) * sc - 30}px`;
    el.style.top = `${box.top + (H / 2 + Math.sin(ang) * k) * sc}px`;
    el.querySelector("svg").style.transform = `rotate(${ang}rad)`;
    el.querySelector("span").textContent = `${i.name} ${Math.round(Math.hypot(i.x - p.x, i.y - p.y) / 4)}m`;
  });
}

// ============================== ISLAND ==============================
// A hand-placed corner of Lantern Quay on a raised plateau, built only from the game's existing art.
class Island extends Phaser.Scene {
  constructor() { super("island"); }
  create() {
    makeGlow(this);
    this.t = 0;
    const T = 16 * S;
    const COLS = 34, ROWS = 24;
    const WW = COLS * T, WH = ROWS * T;
    const cam = this.cameras.main;
    cam.setBounds(-200, -200, WW + 400, WH + 400);
    cam.setBackgroundColor("#155a78");
    // Sea far below the cliffs: scrolls slower than the ground, so the plateau reads as high up.
    this.sea = this.add.tileSprite(0, 0, W + 192, H + 192, "sea", "ocean").setOrigin(0).setScrollFactor(0).setScale(S).setDepth(-50);
    this.seaGlint = this.add.tileSprite(0, 0, W + 192, H + 192, "sea", "ocean_glint").setOrigin(0).setScrollFactor(0).setScale(S).setDepth(-49).setAlpha(0.5);
    // plateau shape: an irregular blob
    const inside = (c, r) => {
      const nx = (c - COLS / 2 + 0.5) / (COLS / 2 - 1.5), ny = (r - ROWS / 2 + 1) / (ROWS / 2 - 2.5);
      const wob = 0.08 * Math.sin(c * 0.9) + 0.06 * Math.cos(r * 1.3);
      return nx * nx + ny * ny < 1 + wob;
    };
    this.inside = (x, y) => inside(Math.floor(x / T), Math.floor(y / T));
    const B = "lantern-harbor/";
    const CLIFF = 3;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!inside(c, r)) continue;
      const edge = !inside(c, r - 1) || !inside(c, r + 1) || !inside(c - 1, r) || !inside(c + 1, r);
      const path = (r === 14 && c > 6 && c < 27) || (c === 17 && r > 14);
      const fr = edge ? "sand" : path ? "path15" : `grass${(c * 7 + r * 3) % 4}`;
      this.add.image(c * T + T / 2, r * T + T / 2, "world", B + fr).setScale(S).setDepth(-10);
      // cliff face under the south edge: rows of darker sand stepping down to the water
      if (!inside(c, r + 1)) {
        for (let k = 1; k <= CLIFF; k++) {
          const v = 200 - k * 38;
          this.add.image(c * T + T / 2, r * T + T / 2 + k * T * 0.62, "world", B + "sand").setScale(S, S * 0.62).setDepth(-11 - k).setTint(Phaser.Display.Color.GetColor(v, v * 0.82, v * 0.66));
        }
        this.add.image(c * T + T / 2, r * T + T / 2 + (CLIFF + 0.6) * T * 0.62, "sea", "foam" + ((c + r) % 3)).setScale(S * 1.6, S).setDepth(-15).setAlpha(0.8);
      }
      if (!inside(c - 1, r) || !inside(c + 1, r)) {
        const side = !inside(c - 1, r) ? -1 : 1;
        this.add.image(c * T + T / 2 + side * T * 0.5, r * T + T / 2 + T * 0.4, "world", B + "sand").setScale(S * 0.3, S).setDepth(-12).setTint(0x8a6a48);
      }
    }
    // pier down the cliff to the sloop
    for (let k = 0; k < 6; k++) this.add.image(17 * T + T / 2, (ROWS - 2 + k) * T * 0.98, "world", "plank").setScale(S).setDepth(-9);
    this.add.image(17 * T + T / 2, (ROWS + 4.4) * T, "world", "sloop").setScale(S).setDepth(-8);

    // objects: [frame, x, y, solid radius]. Depth = their base, so the captain walks behind them.
    this.solids = [];
    this.tall = [];
    const put = (frame, tx, ty, solid = 0, tall = false) => {
      const x = tx * T, y = ty * T;
      const img = this.add.image(x, y, "world", frame).setOrigin(0.5, 1).setScale(S).setDepth(y);
      const sh = this.add.image(x, y, "blob").setScale((img.displayWidth / 32) * 1.1, 1.2).setAlpha(0.22).setDepth(-5).setOrigin(0.5, 0.5);
      img.shadow = sh;
      if (solid) this.solids.push({ x, y: y - 10, r: solid });
      if (tall) this.tall.push(img);
      return img;
    };
    put("house_red", 10, 10, 70, true);
    put("house_blue", 15.5, 9.4, 70, true);
    put("house_red", 22, 10.2, 70, true);
    this.lighthouse = put("lighthouse", 27.5, 8.6, 40, true);
    put("stall", 12, 13.2, 50, true);
    put("stall", 21.5, 13.4, 50, true);
    this.palms = [];
    for (const [x, y] of [[6.5, 9], [8, 15.5], [25, 15.2], [28.5, 12.5], [5, 13], [19.5, 7.5], [13, 17.8], [24, 18]]) this.palms.push(put(x % 2 ? "palm0" : "palm1", x, y, 18, true));
    this.lights = [];
    for (const [x, y] of [[9, 14.2], [14.6, 14.2], [19.4, 14.2], [24.8, 14.2], [17.6, 19.5]]) {
      put("lantern", x, y, 8);
      this.lights.push(this.add.image(x * T, y * T - 78, "glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc860).setScale(4.2).setAlpha(0).setDepth(9100));
    }
    for (const [f, x, y] of [["barrel", 11, 15.3], ["crate", 11.6, 15.5], ["barrel", 23.2, 15.6], ["flower_bed", 16, 11.2], ["signpost", 18.6, 16.2], ["fence_h", 7, 17.3], ["fence_h", 8, 17.3], ["crate", 26.3, 11], ["rock", 30, 14]]) put(f, x, y, f === "flower_bed" ? 0 : 14);
    this.npc = put("fisher_down_0", 18.8, 12.6, 18);

    // captain
    this.player = this.add.image(17.5 * T, 16.5 * T, "world", "captain_down_0").setOrigin(0.5, 1).setScale(S);
    this.pShadow = this.add.image(0, 0, "blob").setScale(1.3, 1).setAlpha(0.3).setDepth(-4);
    this.face = "down";
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setZoom(1);

    // the lighthouse beam at night
    this.beam = this.add.triangle(0, 0, 0, 0, 900, -110, 900, 110, 0xfff2b0, 0.0).setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(9100);
    // gulls overhead with shadows on the ground: a cheap but strong height cue
    this.gulls = Array.from({ length: 3 }, (_, k) => ({
      g: this.add.image(0, 0, "world", "gull0").setScale(S).setDepth(8800).setScrollFactor(1.12),
      sh: this.add.image(0, 0, "blob").setScale(0.55, 0.35).setAlpha(0.2).setDepth(-3),
      ph: k * 2.3,
    }));
    // foreground leaves that slide faster than the camera, so the view has a near layer
    this.fg = [[20, 10, 1.35], [W - 10, 30, 1.3], [10, H - 10, 1.4], [W - 20, H - 20, 1.35]].map(([x, y, f]) =>
      this.add.image(x, y, "world", "leaf_clump").setScale(S * 1.5).setScrollFactor(0).setDepth(9500).setTint(0x7aa07a).setAlpha(0.9).setData("f", f).setData("x", x).setData("y", y));
    this.flies = Array.from({ length: 14 }, () => this.add.image(0, 0, "world", "firefly").setScale(S).setBlendMode(Phaser.BlendModes.ADD).setDepth(9100).setAlpha(0).setData("p", Math.random() * 10).setData("x", (8 + Math.random() * 20) * T).setData("y", (8 + Math.random() * 10) * T));
    this.butter = this.add.image(0, 0, "world", "butterfly0").setScale(S).setDepth(8000);

    this.input2 = bindInput(this);
    this.tint = makeTint(this);
    this.T = T;
    $("hint").textContent = "Touch and hold anywhere to walk · walk behind the houses";
    $("hint").style.opacity = 1;
    hinted = false;
    $("fire").style.display = "none";
    $("dock").style.display = "none";
  }
  update(_, dms) {
    const dt = Math.min(0.05, dms / 1000);
    this.t += dt;
    const t = this.t, T = this.T;
    const dn = dayNight(t + 20, 60);
    const p = this.player;
    const d = this.input2.dir({ x: p.x, y: p.y - 40 });
    const sp = 260;
    if (d.any) {
      const len = Math.hypot(d.dx, d.dy);
      let nx = p.x + (d.dx / len) * sp * dt, ny = p.y + (d.dy / len) * sp * dt;
      for (const s of this.solids) {
        const dd = Math.hypot(nx - s.x, (ny - s.y) * 1.6);
        if (dd < s.r) { const k = s.r / dd; nx = s.x + (nx - s.x) * k; ny = s.y + (ny - s.y) * k / 1; }
      }
      if (this.inside(nx, ny - 8) || (Math.abs(nx - 17.5 * T) < 30 && ny > 20 * T && ny < 27 * T)) { p.x = nx; p.y = ny; }
      this.face = Math.abs(d.dx) > Math.abs(d.dy) ? "side" : d.dy < 0 ? "up" : "down";
      p.setFlipX(this.face === "side" && d.dx < 0);
      p.setFrame(`captain_${this.face}_${Math.floor(t * 8) % 2}`);
    } else p.setFrame(`captain_${this.face}_0`);
    p.setDepth(p.y);
    this.pShadow.setPosition(p.x, p.y - 2);
    // walk behind a building or tree: it turns see-through instead of hiding the captain
    for (const o of this.tall) {
      const behind = p.y < o.y && p.y > o.y - o.displayHeight + 20 && Math.abs(p.x - o.x) < o.displayWidth * 0.45;
      o.setAlpha(Phaser.Math.Linear(o.alpha, behind ? 0.45 : 1, 0.2));
    }
    // shadows lengthen and swing with the sun
    const sunX = Math.cos((t + 20) / 60 * Math.PI * 2);
    for (const o of this.tall) {
      const len = 1 + (1 - Math.max(0, dn.sunH)) * 1.6;
      o.shadow.setPosition(o.x + sunX * 30 * len, o.y - 4).setScale((o.displayWidth / 32) * (0.9 + 0.25 * len), 1.1).setAlpha(0.22 * (1 - dn.night * 0.7));
    }
    this.palms.forEach((o, k) => o.setRotation(Math.sin(t * 1.3 + k) * 0.045));
    this.lights.forEach((l, k) => l.setAlpha(dn.night * (0.7 + Math.sin(t * 7 + k) * 0.06) + dn.dusk * 0.2));
    const lh = this.lighthouse;
    this.beam.setPosition(lh.x, lh.y - lh.displayHeight + 22).setRotation(t * 0.9).setFillStyle(0xfff2b0, dn.night * 0.22);
    this.gulls.forEach((g, k) => {
      const a = t * 0.35 + g.ph;
      const gx = p.x + Math.cos(a) * 340, gy = p.y - 160 + Math.sin(a) * 180;
      g.g.setPosition(gx, gy - 200).setFrame(Math.floor(t * 5 + k) % 2 ? "gull0" : "gull1").setFlipX(Math.sin(a) > 0).setAlpha(1 - dn.night);
      g.sh.setPosition(gx + 40, gy + 40).setAlpha(0.2 * (1 - dn.night));
    });
    const cam = this.cameras.main;
    this.fg.forEach((f) => {
      const k = f.getData("f") - 1;
      f.setPosition(f.getData("x") - ((cam.scrollX * k) % 160), f.getData("y") - ((cam.scrollY * k) % 120));
    });
    this.flies.forEach((f) => {
      const ph = f.getData("p");
      f.setPosition(f.getData("x") + Math.sin(t * 0.7 + ph) * 60, f.getData("y") + Math.cos(t * 0.9 + ph * 2) * 40).setAlpha(dn.night * (0.5 + 0.5 * Math.sin(t * 4 + ph)));
    });
    this.butter.setPosition(16 * T + Math.sin(t * 0.8) * 120, 11 * T + Math.sin(t * 1.7) * 40 - 30).setFrame(`butterfly${Math.floor(t * 10) % 6}`).setAlpha(1 - dn.night);
    this.sea.setTilePosition((cam.scrollX * 0.78) / S + t * 2, (cam.scrollY * 0.78) / S);
    this.seaGlint.setTilePosition((cam.scrollX * 0.78) / S - t * 3, (cam.scrollY * 0.78) / S + t);
    this.tint(dn);
    $("clock").textContent = dn.label;
    if (p.y > 21 * T) { $("dock").style.display = "block"; $("dock").textContent = "SAIL"; } else $("dock").style.display = "none";
  }
}

// ---------- boot ----------
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: W,
  height: H,
  backgroundColor: "#0e4560",
  pixelArt: true,
  roundPixels: true,
  fps: { panicMax: 0, min: 2 },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { keyboard: true, mouse: true, touch: true, activePointers: 3 },
  scene: [Sea, Island],
});
function switchTo(which) {
  const sea = which === "sea";
  game.scene.stop(sea ? "island" : "sea");
  game.scene.start(sea ? "sea" : "island");
  $("tabSea").setAttribute("aria-pressed", sea);
  $("tabIsland").setAttribute("aria-pressed", !sea);
  $("dock").textContent = sea ? "DOCK" : "SAIL";
  document.querySelectorAll(".arrow").forEach((a) => (a.style.display = "none"));
}
$("tabSea").onclick = () => switchTo("sea");
$("tabIsland").onclick = () => switchTo("island");
$("dock").onpointerdown = (e) => { e.stopPropagation(); switchTo($("dock").textContent === "SAIL" ? "sea" : "island"); };
let fpsAcc = 0, fpsN = 0, last = performance.now();
(function loop(now) {
  fpsAcc += now - last; fpsN++; last = now;
  if (fpsAcc > 500) { $("fps").textContent = `${Math.round((fpsN * 1000) / fpsAcc)} FPS`; fpsAcc = 0; fpsN = 0; }
  if (toastT > 0) { toastT -= 16; if (toastT <= 0) $("toast").style.opacity = 0; }
  requestAnimationFrame(loop);
})(last);
drawHud();
window.__proto = { game, hud, switchTo };

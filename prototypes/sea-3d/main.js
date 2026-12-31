// Galewake 3D sea prototype (Option 1): three.js rendered at a low resolution for chunky pixels.
import * as THREE from "three";

const PIXEL_ROWS = 220; // vertical resolution of the 3D view; the canvas is scaled up with pixelated sampling
const CYCLE = 150; // seconds for a full day and night
const FULL_SPEED = 11;
const CRUISE = 5;

const $ = (id) => document.getElementById(id);
const canvas = $("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.5, 400);

function resize() {
  const w = innerWidth, h = innerHeight;
  const s = h / PIXEL_ROWS;
  renderer.setSize(Math.ceil(w / s), PIXEL_ROWS, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

// ---------- waves: the same formula drives the ocean shader and the ship's bobbing ----------
function wave(x, z, t) {
  return (
    0.42 * Math.sin(0.16 * x + 0.85 * t) +
    0.3 * Math.sin(0.21 * z - 1.05 * t + 1.3) +
    0.16 * Math.sin(0.33 * (x + z) + 1.65 * t) +
    0.08 * Math.sin(0.7 * x - 0.5 * z + 2.4 * t)
  );
}
const WAVE_GLSL = `
float wave(vec2 p, float t){
  return 0.42*sin(0.16*p.x+0.85*t)+0.3*sin(0.21*p.y-1.05*t+1.3)+0.16*sin(0.33*(p.x+p.y)+1.65*t)+0.08*sin(0.7*p.x-0.5*p.y+2.4*t);
}`;

// ---------- islands ----------
const ISLANDS = [
  { name: "Lantern Quay", x: 0, z: -70, r: 15, kind: "harbor" },
  { name: "Cinder Shoals", x: 95, z: -150, r: 17, kind: "volcano" },
  { name: "Glassreef", x: -105, z: -125, r: 13, kind: "reef" },
  { name: "Bellmarket", x: -40, z: -230, r: 16, kind: "market" },
];

const sky = { day: new THREE.Color("#8fd6ea"), dusk: new THREE.Color("#f2a374"), night: new THREE.Color("#0b1836") };

const ocean = (() => {
  const geo = new THREE.PlaneGeometry(320, 320, 128, 128);
  geo.rotateX(-Math.PI / 2);
  const isl = ISLANDS.map((i) => new THREE.Vector3(i.x, i.z, i.r));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
      uDeep: { value: new THREE.Color("#1a6f98") },
      uShallow: { value: new THREE.Color("#3cb6d2") },
      uReef: { value: new THREE.Color("#6fe0d6") },
      uFoam: { value: new THREE.Color("#eafcff") },
      uSky: { value: sky.day.clone() },
      uLight: { value: 1 },
      uIsl: { value: isl },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: `${WAVE_GLSL}
      uniform float uTime; varying vec3 vW;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); w.y = wave(w.xz,uTime); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uSun,uDeep,uShallow,uReef,uFoam,uSky,uCam; uniform float uLight,uTime; uniform vec3 uIsl[4]; varying vec3 vW;
      void main(){
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if(n.y<0.0) n=-n;
        float d = max(dot(n,uSun),0.0);
        float band = floor(d*4.0)/4.0;
        vec3 col = mix(uDeep,uShallow,smoothstep(-0.7,0.6,vW.y));
        float reef = 0.0;
        for(int i=0;i<4;i++){ float dd = length(vW.xz-uIsl[i].xy)-uIsl[i].z; reef = max(reef, 1.0-smoothstep(0.0,9.0,dd)); }
        col = mix(col,uReef,floor(reef*3.0)/3.0*0.85);
        col *= 0.62+0.55*band;
        float speck = step(0.62, fract(sin(dot(floor(vW.xz*1.6), vec2(12.9898,78.233)))*43758.5453)); if(vW.y>0.7) col = mix(col,uFoam,0.6*speck*smoothstep(0.7,0.85,vW.y));
        float ring = 0.0;
        for(int i=0;i<4;i++){ float dd = length(vW.xz-uIsl[i].xy)-uIsl[i].z; ring = max(ring, step(abs(dd-1.6-0.5*sin(uTime*1.5+vW.x*0.3)),0.45)); }
        col = mix(col,uFoam,ring*0.8);
        vec3 v = normalize(uCam-vW);
        float spec = pow(max(dot(reflect(-uSun,n),v),0.0),60.0);
        col += step(0.85,spec)*0.3*uLight;
        col *= uLight;
        float fog = smoothstep(70.0,170.0,length(vW.xz-uCam.xz));
        gl_FragColor = vec4(mix(col,uSky,fog),1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);
  return mesh;
})();

const flat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const M = {
  sand: flat("#efd391"), sandDark: flat("#d3ae68"), grass: flat("#5fbf5a"), grassDark: flat("#3f9a49"), rock: flat("#7c7f8a"),
  trunk: flat("#8a5a33"), leaf: flat("#3fae4f"), white: flat("#f3f1ea"), red: flat("#d63a46"), blue: flat("#3f7fd6"),
  wood: flat("#8a5a33"), woodLight: flat("#b7814a"), woodDark: flat("#5d3a20"), black: flat("#24262e"), ash: flat("#4a4048"),
  lava: new THREE.MeshBasicMaterial({ color: "#ff7a2a" }), glass: flat("#9ff0ff", { transparent: true, opacity: 0.85 }),
  lamp: new THREE.MeshBasicMaterial({ color: "#ffe08a" }),
  stall: flat("#f6c24a"),
};
const lamps = []; // meshes that glow at night

function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  (parent || scene).add(m);
  return m;
}
function palm(g, x, z, h = 4, lean = 0.2) {
  const t = mesh(new THREE.CylinderGeometry(0.18, 0.28, h, 5), M.trunk, x, 1.6 + h / 2, z, g);
  t.rotation.z = lean;
  const top = new THREE.Group();
  top.position.set(x - Math.sin(lean) * h / 2, 1.6 + h, z);
  g.add(top);
  for (let i = 0; i < 5; i++) {
    const l = mesh(new THREE.ConeGeometry(0.55, 2.6, 4), M.leaf, 0, 0, 0, top);
    l.rotation.set(Math.PI / 2.3, (i / 5) * Math.PI * 2, 0, "YXZ");
    l.position.set(Math.sin((i / 5) * Math.PI * 2) * 1.1, -0.3, Math.cos((i / 5) * Math.PI * 2) * 1.1);
  }
  return top;
}
function hut(g, x, z, roof, rot = 0) {
  const h = new THREE.Group();
  h.position.set(x, 1.6, z);
  h.rotation.y = rot;
  g.add(h);
  mesh(new THREE.BoxGeometry(2.6, 1.8, 2.2), M.white, 0, 0.9, 0, h);
  const r = mesh(new THREE.ConeGeometry(2.2, 1.5, 4), roof, 0, 2.5, 0, h);
  r.rotation.y = Math.PI / 4;
  mesh(new THREE.BoxGeometry(0.6, 1, 0.1), M.woodDark, 0, 0.5, 1.12, h);
  const w = mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), M.lamp, 0.85, 1.1, 1.12, h);
  lamps.push(w);
}
const sways = [];
const beams = [];
const smoke = [];

function buildIsland(i) {
  const g = new THREE.Group();
  g.position.set(i.x, 0, i.z);
  scene.add(g);
  const r = i.r;
  mesh(new THREE.CylinderGeometry(r, r * 1.12, 3.2, 11), i.kind === "volcano" ? M.ash : M.sand, 0, 0, 0, g);
  if (i.kind !== "reef") mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.92, 1.6, 10), i.kind === "volcano" ? M.rock : M.grass, 0, 1.6, 0, g);
  // pier toward the south
  for (let k = 0; k < 4; k++) mesh(new THREE.BoxGeometry(2, 0.3, 1.6), M.woodLight, 0, 1.0, r + 0.6 + k * 1.6, g);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) mesh(new THREE.CylinderGeometry(0.15, 0.15, 2, 4), M.woodDark, s * 0.9, 0.2, r + 1.2 + k * 2, g);
  if (i.kind === "harbor") {
    hut(g, -4, 2, M.red, 0.2); hut(g, 3.5, 3.5, M.blue, -0.3); hut(g, -1, -3.5, M.red, 0.5);
    sways.push(palm(g, -8, -5, 4.5, 0.25), palm(g, 8, -3, 4, -0.2), palm(g, 9, 6, 3.6, -0.3), palm(g, -9, 6, 3.8, 0.3));
    const lh = new THREE.Group(); lh.position.set(5, 2.4, -8); g.add(lh);
    for (let k = 0; k < 4; k++) mesh(new THREE.CylinderGeometry(1.05 - k * 0.12, 1.15 - k * 0.12, 1.6, 8), k % 2 ? M.red : M.white, 0, 0.8 + k * 1.6, 0, lh);
    const lamp = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.9, 8), M.lamp, 0, 7.2, 0, lh); lamps.push(lamp);
    mesh(new THREE.ConeGeometry(0.9, 0.9, 8), M.red, 0, 8.1, 0, lh);
    const beam = mesh(new THREE.ConeGeometry(2.6, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: "#fff2b0", transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, 0, 0);
    beam.geometry.translate(0, -13, 0); beam.geometry.rotateZ(Math.PI / 2);
    const pivot = new THREE.Group(); pivot.position.set(0, 7.2, 0); lh.add(pivot); pivot.add(beam);
    beams.push({ pivot, beam });
  }
  if (i.kind === "volcano") {
    mesh(new THREE.CylinderGeometry(2.6, r * 0.72, 9, 9), M.ash, 0, 6.4, -1, g);
    mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.5, 9), M.lava, 0, 10.8, -1, g);
    for (let k = 0; k < 6; k++) smoke.push(mesh(new THREE.IcosahedronGeometry(1.2, 0), flat("#6b6270", { transparent: true, opacity: 0.6 }), 0, 11 + k * 2, -1, g));
    sways.push(palm(g, 10, 6, 3.4, -0.3));
    lamps.push(mesh(new THREE.BoxGeometry(1.2, 0.3, 4), M.lava, 4, 4.5, 3, g));
  }
  if (i.kind === "reef") {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const c = mesh(new THREE.OctahedronGeometry(1.1 + (k % 3) * 0.5, 0), M.glass, Math.cos(a) * r * 0.55, 2.6 + (k % 2), Math.sin(a) * r * 0.55, g);
      c.scale.y = 1.8; c.rotation.y = a;
    }
    sways.push(palm(g, -2, 0, 4.2, 0.15), palm(g, 3, -3, 3.6, -0.25));
    hut(g, 1, 4, M.blue, 0);
  }
  if (i.kind === "market") {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      const s = new THREE.Group(); s.position.set(Math.cos(a) * 6, 2.4, Math.sin(a) * 6); s.rotation.y = -a; g.add(s);
      mesh(new THREE.BoxGeometry(2.2, 1.2, 1.4), M.woodLight, 0, 0.6, 0, s);
      mesh(new THREE.BoxGeometry(2.6, 0.25, 1.9), k % 2 ? M.red : M.stall, 0, 1.6, 0, s);
    }
    const tower = new THREE.Group(); tower.position.set(0, 2.4, -2); g.add(tower);
    mesh(new THREE.BoxGeometry(2.4, 6, 2.4), M.white, 0, 3, 0, tower);
    mesh(new THREE.ConeGeometry(2.1, 2.4, 4), M.blue, 0, 7.2, 0, tower).rotation.y = Math.PI / 4;
    lamps.push(mesh(new THREE.SphereGeometry(0.7, 6, 4), M.lamp, 0, 4.8, 1.25, tower));
    sways.push(palm(g, -10, 4, 4, 0.3), palm(g, 10, 3, 4.2, -0.3));
  }
  i.group = g;
}
ISLANDS.forEach(buildIsland);

// ---------- ships ----------
function makeShip(hull, sail, flag) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const shape = new THREE.Shape();
  shape.moveTo(0, 2.3); shape.lineTo(0.95, 1.0); shape.lineTo(0.95, -1.6); shape.lineTo(0.65, -2.05); shape.lineTo(-0.65, -2.05); shape.lineTo(-0.95, -1.6); shape.lineTo(-0.95, 1.0); shape.closePath();
  const hg = new THREE.ExtrudeGeometry(shape, { depth: 0.95, bevelEnabled: false });
  hg.rotateX(-Math.PI / 2);
  const hm = mesh(hg, flat(hull), 0, -0.4, 0, body);
  const dg = new THREE.ShapeGeometry(shape); dg.rotateX(-Math.PI / 2); dg.scale(0.86, 1, 0.9);
  mesh(dg, M.woodLight, 0, 0.57, 0, body);
  mesh(new THREE.BoxGeometry(1.3, 0.55, 0.9), flat(hull), 0, 0.85, 1.4, body);
  mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 5), M.woodDark, 0, 2.2, -0.2, body);
  for (const [w, h, y] of [[2.1, 1.5, 2.1], [1.5, 1.0, 3.35]]) {
    const sg = new THREE.PlaneGeometry(w, h, 4, 2);
    const p = sg.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k) / (w / 2); p.setZ(k, -0.32 * (1 - x * x)); }
    sg.computeVertexNormals();
    mesh(sg, flat(sail, { side: THREE.DoubleSide, emissive: new THREE.Color(sail).multiplyScalar(0.45) }), 0, y, -0.05, body);
  }
  const fl = mesh(new THREE.PlaneGeometry(0.7, 0.4), flat(flag, { side: THREE.DoubleSide }), 0.35, 4.15, -0.2, body);
  fl.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.6, 5), M.black, s * 0.98, 0.35, -0.3, body).rotation.z = Math.PI / 2;
  const lamp = mesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), M.lamp, 0, 1.35, 1.95, body);
  lamps.push(lamp);
  body.scale.setScalar(1.25);
  scene.add(g);
  return { g, body, flag: fl, hullMesh: hm, x: 0, z: 0, yaw: 0, speed: 0, turn: 0, sink: 0 };
}

const player = makeShip("#7a4a28", "#f3efe4", "#d63a46");
player.z = 4;
const marine = makeShip("#2f4f7f", "#e8eef8", "#3f7fd6");
Object.assign(marine, { x: 40, z: -40, yaw: 1.2, home: { x: 30, z: -45 }, hp: 3, reload: 2, respawn: 0 });

// ---------- wake, splashes, cannonballs, pickups ----------
const foamGeo = new THREE.PlaneGeometry(0.7, 0.7); foamGeo.rotateX(-Math.PI / 2);
const wakePool = Array.from({ length: 70 }, () => {
  const m = mesh(foamGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  return { m, life: 0, vx: 0, vz: 0 };
});
let wakeI = 0;
function spawnFoam(x, z, vx, vz, size = 1) {
  const f = wakePool[wakeI++ % wakePool.length];
  f.m.position.set(x, 0, z); f.m.scale.setScalar(size); f.life = 1; f.vx = vx; f.vz = vz;
}
const balls = [];
const ballGeo = new THREE.SphereGeometry(0.32, 6, 4);
function fireBall(from, tx, tz, owner) {
  const m = mesh(ballGeo, M.black, from.x, 1.2, from.z);
  const dist = Math.hypot(tx - from.x, tz - from.z);
  const time = Math.min(1.6, 0.5 + dist / 26);
  balls.push({ m, sx: from.x, sz: from.z, tx, tz, t: 0, time, owner });
}
const pickups = [];
const crateGeo = new THREE.BoxGeometry(1.1, 0.8, 1.1);
function spawnPickup() {
  const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 40;
  const x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d;
  if (ISLANDS.some((i) => Math.hypot(x - i.x, z - i.z) < i.r + 4)) return;
  pickups.push({ m: mesh(crateGeo, Math.random() < 0.5 ? M.woodLight : M.stall, x, 0, z), x, z, ph: Math.random() * 6 });
}
for (let k = 0; k < 6; k++) spawnPickup();

// sky dressing
const stars = (() => {
  const g = new THREE.BufferGeometry();
  const v = [];
  for (let k = 0; k < 260; k++) { const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 0.9; v.push(Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(p);
  return p;
})();
const clouds = Array.from({ length: 9 }, (_, k) => {
  const c = new THREE.Group();
  for (let j = 0; j < 3; j++) mesh(new THREE.IcosahedronGeometry(2.6 + j * 0.8, 0), flat("#ffffff", { transparent: true, opacity: 0.92 }), j * 2.6, j % 2 ? 0.8 : 0, (j - 1) * 1.2, c);
  c.scale.y = 0.45;
  c.position.set((k - 4) * 28 + Math.random() * 10, 24 + Math.random() * 6, -60 - Math.random() * 120);
  scene.add(c);
  return c;
});

const hemi = new THREE.HemisphereLight("#cfefff", "#2a5a6a", 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight("#fff2d6", 1.6);
scene.add(sun);
scene.fog = new THREE.Fog(sky.day.clone(), 80, 180);

// ---------- input: touch anywhere to steer (screen up = north) ----------
const input = { down: false, x: 0, y: 0, held: 0, keys: new Set() };
canvas.addEventListener("pointerdown", (e) => { input.down = true; input.x = e.clientX; input.y = e.clientY; hideHint(); });
addEventListener("pointermove", (e) => { if (input.down) { input.x = e.clientX; input.y = e.clientY; } });
addEventListener("pointerup", () => { input.down = false; });
addEventListener("pointercancel", () => { input.down = false; });
addEventListener("keydown", (e) => { input.keys.add(e.key.toLowerCase()); if (e.key === " ") tryFire(); hideHint(); });
addEventListener("keyup", (e) => input.keys.delete(e.key.toLowerCase()));
let hintT = 0;
function hideHint() { if (!hintT) { hintT = 1; setTimeout(() => ($("hint").style.opacity = 0), 2500); } }

// ---------- state & HUD ----------
const st = { hearts: 5, gold: 120, bounty: 0, flash: 0, toastT: 0, shake: 0 };
function toast(text, ms = 1800) { const t = $("toast"); t.textContent = text; t.style.opacity = 1; st.toastT = ms / 1000; }
function hud() {
  $("hearts").textContent = "♥".repeat(st.hearts) + "♡".repeat(5 - st.hearts);
  $("gold").textContent = `${st.gold}g`;
  $("wanted").textContent = st.bounty ? `Wanted ${st.bounty}` : "No bounty";
}
hud();
const fireBtn = $("fire"), dockBtn = $("dock");
fireBtn.addEventListener("pointerdown", (e) => { e.stopPropagation(); tryFire(); });
dockBtn.addEventListener("pointerdown", (e) => { e.stopPropagation(); toast("Here the game would load the 2D island (Phaser) as it does today", 2600); });
let playerReload = 0;
function tryFire() {
  if (playerReload > 0 || marine.sink) return;
  if (Math.hypot(marine.x - player.x, marine.z - player.z) > 30) return;
  playerReload = 0.9;
  fireBall(player, marine.x + Math.sin(-marine.yaw) * marine.speed * 0.6, marine.z - Math.cos(marine.yaw) * marine.speed * 0.6, "player");
}
const arrowEls = ISLANDS.map((i) => {
  const a = document.createElement("div");
  a.className = "arrow";
  a.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18"><path d="M3 2 L16 9 L3 16 L6 9 Z" fill="#ffd166" stroke="#3a2a00" stroke-width="1"/></svg> <span></span>';
  $("arrows").appendChild(a);
  return a;
});

// ---------- simulation ----------
const tmp = new THREE.Vector3();
function steerShip(s, tx, tz, maxSpeed, dt, accel = 3) {
  const want = Math.atan2(-(tx - s.x), -(tz - s.z));
  const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
  const turn = Math.max(-1.7, Math.min(1.7, diff * 3)) * dt;
  s.yaw += turn;
  s.turn = turn / dt;
  s.speed += (maxSpeed - s.speed) * Math.min(1, accel * dt);
}
function moveShip(s, dt) {
  s.x += -Math.sin(s.yaw) * s.speed * dt;
  s.z += -Math.cos(s.yaw) * s.speed * dt;
  for (const i of ISLANDS) {
    const d = Math.hypot(s.x - i.x, s.z - i.z), min = i.r * 1.12 + 1.6;
    if (d < min) { s.x = i.x + ((s.x - i.x) / d) * min; s.z = i.z + ((s.z - i.z) / d) * min; s.speed *= 0.9; }
  }
}
function poseShip(s, t) {
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  const hb = wave(s.x + fx * 2, s.z + fz * 2, t), hs = wave(s.x - fx * 2, s.z - fz * 2, t);
  const hl = wave(s.x - fz, s.z + fx, t), hr = wave(s.x + fz, s.z - fx, t);
  s.g.position.set(s.x, (hb + hs) / 2 + 0.15 - s.sink * 3, s.z);
  s.g.rotation.set(Math.atan2(hb - hs, 4) + s.sink * 0.6, s.yaw, Math.atan2(hl - hr, 2) * 0.8 - s.turn * 0.12 + s.sink * 0.5, "YXZ");
  s.flag.rotation.x = Math.sin(t * 9 + s.x) * 0.25;
}

const clock = new THREE.Clock();
let t = 0, fpsAcc = 0, fpsN = 0, wakeT = 0, pickT = 0;
const tmpCol = new THREE.Color();

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  t += dt;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { $("fps").textContent = `${Math.round(fpsN / fpsAcc)} FPS`; fpsAcc = 0; fpsN = 0; }

  // player steering: the touch point relative to the ship on screen sets the heading
  let dx = 0, dz = 0;
  if (input.down) {
    tmp.set(player.x, 0.5, player.z).project(camera);
    const sx = (tmp.x * 0.5 + 0.5) * innerWidth, sy = (-tmp.y * 0.5 + 0.5) * innerHeight;
    dx = input.x - sx; dz = input.y - sy;
    input.held += dt;
  } else input.held = 0;
  const k = input.keys;
  if (k.has("arrowleft") || k.has("a")) dx -= 1;
  if (k.has("arrowright") || k.has("d")) dx += 1;
  if (k.has("arrowup") || k.has("w")) dz -= 1;
  if (k.has("arrowdown") || k.has("s")) dz += 1;
  const steering = Math.hypot(dx, dz) > 0.5;
  if (steering) steerShip(player, player.x + dx, player.z + dz, input.held > 0.6 || k.size ? FULL_SPEED : CRUISE + 2, dt);
  else { player.speed += (CRUISE * 0.6 - player.speed) * Math.min(1, dt); player.turn *= 0.9; }
  moveShip(player, dt);
  poseShip(player, t);

  // Armada ship: patrols, chases when close, fires
  const md = Math.hypot(marine.x - player.x, marine.z - player.z);
  if (marine.sink) {
    marine.sink = Math.min(1, marine.sink + dt * 0.35);
    marine.respawn -= dt;
    if (marine.respawn <= 0) Object.assign(marine, { sink: 0, hp: 3, x: player.x + 70, z: player.z - 60, speed: 0 });
  } else if (md < 42) {
    steerShip(marine, player.x, player.z, 8, dt, 1.5);
    marine.reload -= dt;
    if (marine.reload <= 0 && md < 26) {
      marine.reload = 2.4;
      fireBall(marine, player.x - Math.sin(player.yaw) * player.speed * 0.9, player.z - Math.cos(player.yaw) * player.speed * 0.9, "marine");
    }
  } else {
    const a = t * 0.15;
    steerShip(marine, marine.home.x + Math.cos(a) * 25, marine.home.z + Math.sin(a) * 25, 4, dt, 1);
  }
  if (!marine.sink) moveShip(marine, dt);
  poseShip(marine, t);
  fireBtn.style.display = md < 30 && !marine.sink ? "block" : "none";
  playerReload -= dt;

  // cannonballs fly in an arc and splash
  for (let b = balls.length - 1; b >= 0; b--) {
    const ball = balls[b];
    ball.t += dt / ball.time;
    const u = Math.min(1, ball.t);
    ball.m.position.set(ball.sx + (ball.tx - ball.sx) * u, 1.2 + Math.sin(u * Math.PI) * 4 - u * 1.2, ball.sz + (ball.tz - ball.sz) * u);
    if (u >= 1) {
      scene.remove(ball.m);
      balls.splice(b, 1);
      for (let s = 0; s < 8; s++) { const a = (s / 8) * Math.PI * 2; spawnFoam(ball.tx, ball.tz, Math.cos(a) * 3, Math.sin(a) * 3, 1.4); }
      const target = ball.owner === "marine" ? player : marine;
      if (Math.hypot(target.x - ball.tx, target.z - ball.tz) < 2.4) {
        if (ball.owner === "marine") {
          st.hearts -= 1; st.flash = 0.35; st.shake = 0.4;
          if (st.hearts <= 0) { st.hearts = 5; st.gold = Math.max(0, st.gold - 40); Object.assign(player, { x: 0, z: 4, speed: 0 }); toast("Sunk! Towed back to Lantern Quay (-40g)", 2400); }
        } else {
          marine.hp -= 1;
          if (marine.hp <= 0) { marine.sink = 0.01; marine.respawn = 12; st.bounty += 120; st.gold += 60; toast("Armada sloop sunk · bounty +120"); }
          else toast(`Hit! ${marine.hp} more`, 900);
        }
        hud();
      }
    }
  }

  // wake foam behind the stern
  wakeT -= dt;
  for (const s of [player, marine]) {
    if (s.speed > 1.5 && !s.sink && wakeT <= 0) {
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      spawnFoam(s.x - fx * 2.2 + fz * 0.6, s.z - fz * 2.2 - fx * 0.6, fz * 0.8, -fx * 0.8, 0.9);
      spawnFoam(s.x - fx * 2.2 - fz * 0.6, s.z - fz * 2.2 + fx * 0.6, -fz * 0.8, fx * 0.8, 0.9);
    }
  }
  if (wakeT <= 0) wakeT = 0.06;
  for (const f of wakePool) {
    if (f.life <= 0) continue;
    f.life -= dt * 0.7;
    f.m.position.x += f.vx * dt; f.m.position.z += f.vz * dt;
    f.m.position.y = wave(f.m.position.x, f.m.position.z, t) + 0.12;
    f.m.material.opacity = Math.max(0, f.life) * 0.85;
    f.m.scale.setScalar(f.m.scale.x + dt * 0.6);
  }

  // floating crates
  pickT -= dt;
  if (pickT <= 0 && pickups.length < 7) { spawnPickup(); pickT = 3; }
  for (let p = pickups.length - 1; p >= 0; p--) {
    const c = pickups[p];
    c.m.position.y = wave(c.x, c.z, t) + 0.15;
    c.m.rotation.set(Math.sin(t * 1.3 + c.ph) * 0.25, t * 0.3 + c.ph, Math.cos(t * 1.1 + c.ph) * 0.25);
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (d < 2.6) { scene.remove(c.m); pickups.splice(p, 1); st.gold += 15; hud(); toast("+15g", 700); }
    else if (d > 110) { scene.remove(c.m); pickups.splice(p, 1); }
  }

  // day and night
  const phase = (t / CYCLE + 0.08) % 1; // 0..0.55 day, then dusk, night, dawn
  const sunH = Math.sin(phase * Math.PI * 2);
  const light = THREE.MathUtils.clamp(0.28 + sunH * 0.9, 0.28, 1);
  const duskAmt = THREE.MathUtils.clamp(1 - Math.abs(sunH) * 3.2, 0, 1);
  tmpCol.copy(sky.night).lerp(sky.day, THREE.MathUtils.clamp(sunH * 2 + 0.5, 0, 1)).lerp(sky.dusk, duskAmt * 0.7);
  scene.background = tmpCol;
  scene.fog.color.copy(tmpCol);
  ocean.material.uniforms.uSky.value.copy(tmpCol);
  ocean.material.uniforms.uLight.value = light;
  sun.intensity = 0.2 + Math.max(0, sunH) * 1.5;
  hemi.intensity = 0.35 + light * 0.6;
  sun.position.set(Math.cos(phase * Math.PI * 2) * 50, Math.max(8, sunH * 60), -30);
  ocean.material.uniforms.uSun.value.copy(sun.position).normalize();
  const night = THREE.MathUtils.clamp(-sunH * 2 + 0.2, 0, 1);
  stars.material.opacity = night;
  stars.position.set(player.x, 0, player.z);
  for (const l of lamps) l.material.color.setRGB(1, 0.85 + night * 0.15, 0.45 + night * 0.2).multiplyScalar(0.5 + night * 0.9);
  for (const b of beams) { b.pivot.rotation.y = t * 0.9; b.beam.material.opacity = night * 0.28; }
  $("clock").textContent = sunH > 0.25 ? "Day" : sunH > -0.15 ? (Math.cos(phase * Math.PI * 2) < 0 ? "Dusk · patrols light up" : "Dawn") : "Night · rare loot, more danger";
  for (const c of clouds) { c.position.x += dt * 1.5; if (c.position.x - player.x > 140) c.position.x -= 280; }
  for (const [n, s] of smoke.entries()) { s.position.y = 11 + ((t * 1.2 + n * 2) % 12); s.material.opacity = 0.6 * (1 - (s.position.y - 11) / 12); s.scale.setScalar(1 + (s.position.y - 11) * 0.15); }
  for (const [n, s] of sways.entries()) s.rotation.z = Math.sin(t * 1.4 + n) * 0.08;

  // ocean follows the ship, snapped to its grid so the waves don't slide
  const step = 320 / 128;
  ocean.position.set(Math.round(player.x / step) * step, 0, Math.round(player.z / step) * step);
  ocean.material.uniforms.uTime.value = t;

  // camera: fixed north-up, tilted to show the horizon
  const shake = st.shake > 0 ? (Math.random() - 0.5) * st.shake : 0;
  st.shake = Math.max(0, st.shake - dt);
  camera.position.set(player.x + shake, 11.5, player.z + 15);
  camera.lookAt(player.x, 0, player.z - 9);
  ocean.material.uniforms.uCam.value.copy(camera.position);

  // edge arrows to islands off screen, dock button at a pier
  let nearPier = false;
  ISLANDS.forEach((i, n) => {
    const el = arrowEls[n];
    tmp.set(i.x, 2, i.z).project(camera);
    const on = tmp.z < 1 && Math.abs(tmp.x) < 0.95 && Math.abs(tmp.y) < 0.95;
    const dist = Math.hypot(i.x - player.x, i.z - player.z);
    if (Math.hypot(player.x - i.x, player.z - (i.z + i.r + 6)) < 7) nearPier = true;
    if (on) { el.style.display = "none"; return; }
    let ax = i.x - player.x, az = i.z - player.z;
    const ang = Math.atan2(az, ax);
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const rx = cx - 70, ry = cy - 60;
    const sc = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
    el.style.display = "block";
    el.style.left = `${cx + Math.cos(ang) * sc - 40}px`;
    el.style.top = `${cy + Math.sin(ang) * sc}px`;
    el.querySelector("svg").style.transform = `rotate(${ang}rad)`;
    el.querySelector("span").textContent = `${i.name} ${Math.round(dist * 4)}m`;
  });
  // keep edge labels from overlapping
  const shown = arrowEls.filter((e) => e.style.display === "block").map((e) => ({ e, x: parseFloat(e.style.left), y: parseFloat(e.style.top) })).sort((a, b) => a.x - b.x);
  for (let n = 1; n < shown.length; n++) {
    const a = shown[n - 1], b = shown[n];
    if (Math.abs(a.y - b.y) < 26 && b.x - a.x < 170) { b.x = a.x + 170; b.e.style.left = `${b.x}px`; }
  }
  dockBtn.style.display = nearPier ? "block" : "none";

  if (st.toastT > 0) { st.toastT -= dt; if (st.toastT <= 0) $("toast").style.opacity = 0; }
  if (st.flash > 0) { st.flash -= dt; canvas.style.filter = "brightness(1.6) saturate(0.4)"; } else canvas.style.filter = "";

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
window.__proto = { player, marine, st, ISLANDS, skip: (s) => { t += s; } };
requestAnimationFrame(frame);

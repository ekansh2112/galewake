import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type ModelKey =
  | "ship"
  | "boat"
  | "cannon"
  | "wall"
  | "gate"
  | "barrel"
  | "chest";

const PATHS: Record<ModelKey, string> = {
  ship: "./assets/models/ship-pirate-large.glb",
  boat: "./assets/models/boat-row-small.glb",
  cannon: "./assets/models/cannon.glb",
  wall: "./assets/models/castle-wall.glb",
  gate: "./assets/models/castle-gate.glb",
  barrel: "./assets/models/barrel.glb",
  chest: "./assets/models/chest.glb",
};

const TARGET: Record<ModelKey, number> = {
  ship: 18,
  boat: 12,
  cannon: 4.6,
  wall: 9.5,
  gate: 11,
  barrel: 4.4,
  chest: 4.6,
};

export class ModelBank {
  private templates = new Map<ModelKey, THREE.Object3D>();
  loaded = false;

  async load(): Promise<void> {
    const loader = new GLTFLoader();
    await Promise.all(
      (Object.keys(PATHS) as ModelKey[]).map(async (key) => {
        try {
          const gltf = await loader.loadAsync(PATHS[key]);
          const root = gltf.scene;
          normalize(root, TARGET[key]);
          root.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          this.templates.set(key, root);
        } catch {
          this.templates.set(key, fallback(key));
        }
      }),
    );
    this.loaded = true;
  }

  clone(key: ModelKey): THREE.Object3D {
    const template = this.templates.get(key) ?? fallback(key);
    return template.clone(true);
  }
}

function normalize(root: THREE.Object3D, target: number): void {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const max = Math.max(size.x, size.y, size.z, 0.001);
  root.scale.multiplyScalar(target / max);
  const fitted = new THREE.Box3().setFromObject(root);
  const center = fitted.getCenter(new THREE.Vector3());
  root.position.sub(center);
  root.position.y += fitted.getSize(new THREE.Vector3()).y / 2;
}

function fallback(key: ModelKey): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7, flatShading: true });
  const sail = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.55, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5b73b, roughness: 0.4, flatShading: true });
  if (key === "ship" || key === "boat") {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(key === "ship" ? 10 : 7, 2.2, 3.4), wood);
    hull.position.y = 1.1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 7, 6), wood);
    mast.position.y = 5;
    const cloth = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 3), sail);
    cloth.position.set(0.2, 5.2, 0);
    cloth.rotation.z = Math.PI;
    group.add(hull, mast, cloth);
  } else if (key === "cannon") {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 3.2, 8), stone);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.y = 1;
    group.add(barrel);
  } else if (key === "wall" || key === "gate") {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(key === "gate" ? 10 : 8, 6, 2.2), stone);
    wall.position.y = 3;
    group.add(wall);
  } else if (key === "barrel") {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 8), wood);
    barrel.position.y = 1.1;
    group.add(barrel);
  } else {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 1.6), gold);
    chest.position.y = 0.8;
    group.add(chest);
  }
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return group;
}

function mat(color: number, roughness = 0.78): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
}

function foamRing(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.96, radius * 1.14, 36),
    new THREE.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.1;
  mesh.name = "foam-ring";
  return mesh;
}

function tree(x: number, z: number, scale = 1, pine = false): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.38 * scale, 2.2 * scale, 5), mat(0x7a4a24, 0.9));
  trunk.position.y = 1.1 * scale;
  const crown = new THREE.Mesh(
    new THREE.ConeGeometry((pine ? 1.25 : 1.7) * scale, (pine ? 4.4 : 3.6) * scale, pine ? 5 : 6),
    mat(pine ? 0x2f7d45 : 0x3fa963, 0.7),
  );
  crown.position.y = (pine ? 3.8 : 3.4) * scale;
  trunk.castShadow = true;
  crown.castShadow = true;
  group.add(trunk, crown);
  group.position.set(x, 1.4, z);
  return group;
}

export function makeIsland(
  radius: number,
  reef: boolean,
  silhouette: "sandbar" | "watch" | "stack" | "crescent" | "ring" | "citadel" = reef ? "sandbar" : "watch",
  hillScale = 1,
): THREE.Group {
  const group = new THREE.Group();
  group.add(foamRing(radius));
  const sandColor = silhouette === "sandbar" ? 0xf0ddb0 : 0xecd298;
  const segs = silhouette === "ring" || silhouette === "crescent" ? 10 : silhouette === "stack" ? 6 : 8;
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * (silhouette === "crescent" ? 0.78 : 0.92), radius * 1.08, 2.2, segs),
    mat(reef && silhouette === "stack" ? 0xd7c39a : sandColor, 0.92),
  );
  sand.position.y = 0.7;
  if (silhouette === "crescent") sand.scale.set(1.18, 1, 0.72);
  sand.receiveShadow = true;
  sand.castShadow = true;
  group.add(sand);
  if (silhouette === "ring") {
    const lagoon = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.42, 16),
      new THREE.MeshBasicMaterial({ color: 0x17a2b8, transparent: true, opacity: 0.92 }),
    );
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.y = 1.85;
    group.add(lagoon);
  }
  if (!reef || silhouette === "watch" || silhouette === "citadel" || silhouette === "crescent" || silhouette === "ring") {
    const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.46 * hillScale, 0), mat(0x3fa963, 0.72));
    hill.position.set(-radius * 0.16, 3.1 * hillScale, -radius * 0.08);
    hill.scale.y = 0.62;
    hill.castShadow = true;
    const ridge = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.34 * hillScale, 0), mat(0x4caf58, 0.7));
    ridge.position.set(radius * 0.28, 2.8 * hillScale, -radius * 0.16);
    ridge.scale.y = 0.64;
    ridge.castShadow = true;
    const pine = silhouette === "crescent" || silhouette === "ring";
    group.add(
      hill,
      ridge,
      tree(radius * 0.22, radius * 0.18, 0.9 * hillScale, pine),
      tree(-radius * 0.3, -radius * 0.12, 0.75 * hillScale, pine),
    );
    if (pine) group.add(tree(radius * 0.05, -radius * 0.28, 1.05, true));
  } else {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.42, 0), mat(0x8b93a0, 0.86));
    rock.position.y = 2.1;
    rock.castShadow = true;
    const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.26, 0), mat(0x6b7280, 0.86));
    rockB.position.set(radius * 0.28, 1.6, radius * 0.1);
    rockB.castShadow = true;
    group.add(rock, rockB);
    if (silhouette === "stack") {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.28, radius * 0.08, 6, 10, Math.PI), mat(0x9aa3ad, 0.8));
      arch.position.set(-radius * 0.1, 2.4, radius * 0.18);
      arch.rotation.y = 0.6;
      group.add(arch);
    }
  }
  return group;
}

export function makeHarbor(): THREE.Group {
  const group = makeIsland(32, false, "watch", 1.05);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 13, 8), mat(0xf8fafc, 0.42));
  tower.position.set(7, 12.4, 9);
  tower.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 2.4, 8), mat(0xef4444, 0.5));
  stripe.position.set(7, 14.8, 9);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.4, 8), mat(0xef4444, 0.48));
  cap.position.set(7, 20.4, 9);
  cap.castShadow = true;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf5b73b, emissiveIntensity: 0.8 }),
  );
  lamp.position.set(7, 18.1, 9);
  const dock = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 3.4), mat(0x8a5a2b, 0.8));
  dock.position.set(18, 1.1, 12);
  dock.castShadow = true;
  group.add(tower, stripe, cap, lamp, dock, tree(8, -8, 1.05), tree(-2, -10, 0.85));
  return group;
}

export function makeFort(models: ModelBank, radius: number, stars: 1 | 2 | 3 = 2): THREE.Group {
  const group = makeIsland(radius, false, stars === 3 ? "citadel" : "watch", stars === 3 ? 1.2 : 1);
  const keepH = stars === 3 ? 10.4 : stars === 1 ? 5.4 : 7.2;
  const keep = new THREE.Mesh(new THREE.BoxGeometry(stars === 3 ? 10.5 : 8.5, keepH, stars === 3 ? 10.5 : 8.5), mat(0xd6dde6, 0.7));
  keep.position.y = 2.6 + keepH / 2;
  keep.castShadow = true;
  keep.name = "keep";
  const roof = new THREE.Mesh(new THREE.ConeGeometry(stars === 3 ? 7.6 : 6.4, 3.4, 4), mat(0xef4444, 0.55));
  roof.position.y = keep.position.y + keepH / 2 + 1.6;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.name = "roof";
  const gate = models.clone("gate");
  gate.position.set(0, 1.2, radius * 0.42);
  const wallA = models.clone("wall");
  wallA.position.set(-radius * 0.38, 1.2, 0);
  wallA.rotation.y = Math.PI / 2;
  const wallB = models.clone("wall");
  wallB.position.set(radius * 0.38, 1.2, 0);
  wallB.rotation.y = Math.PI / 2;
  const wallC = models.clone("wall");
  wallC.position.set(0, 1.2, -radius * 0.38);
  const cannonA = models.clone("cannon");
  cannonA.position.set(-6, 1.4, radius * 0.28);
  const cannonB = models.clone("cannon");
  cannonB.position.set(6, 1.4, radius * 0.28);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.2, 6), mat(0x7f1d1d, 0.6));
  pole.position.set(0, roof.position.y + 2.6, 0);
  pole.name = "flag-pole";
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, flatShading: true }),
  );
  flag.position.set(1.4, roof.position.y + 4.5, 0);
  flag.name = "flag";
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.95, radius * 1.18, 28),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.16;
  ring.name = "conquer-ring";
  const barBg = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 1.1),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.8 }),
  );
  barBg.position.set(0, roof.position.y + 6.4, 0);
  const bar = new THREE.Mesh(
    new THREE.PlaneGeometry(13.2, 0.7),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  bar.position.set(0, roof.position.y + 6.4, 0.05);
  bar.name = "hp-bar";
  group.add(keep, roof, gate, wallA, wallB, wallC, cannonA, cannonB, pole, flag, ring, barBg, bar);
  if (stars >= 2) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 8.4, 7), mat(0xcbd5e1, 0.7));
    tower.position.set(-radius * 0.28, 6.2, -radius * 0.22);
    tower.castShadow = true;
    group.add(tower);
  }
  if (stars === 3) {
    const towerB = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 10.2, 7), mat(0xb8c2cc, 0.7));
    towerB.position.set(radius * 0.3, 7.1, -radius * 0.18);
    towerB.castShadow = true;
    group.add(towerB);
  }
  return group;
}

export function makeWake(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 7),
    new THREE.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: 0.72, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(1.8, 0.7, 1);
  mesh.position.y = 0.12;
  return mesh;
}

export function makeEnemyShot(): THREE.Group {
  const group = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(1.72, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x1f1308, transparent: true, opacity: 0.92, depthWrite: false }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.78, depthWrite: false }),
  );
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff4c2,
      emissive: 0xffe066,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    }),
  );
  group.add(rim, halo, core);
  return group;
}

export function makePlayerShot(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, emissive: 0x334155, emissiveIntensity: 0.2 }),
  );
}

export function makeTelegraph(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.78, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.2;
  return mesh;
}

export function makeSplashBurst(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 2.4, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.18;
  return mesh;
}

export function makeLabelSprite(text: string, fill = "#0f172a", color = "#f8fafc"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = fill;
    ctx.roundRect(8, 10, 240, 44, 16);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = "bold 26px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(16, 4, 1);
  sprite.position.y = 12;
  return sprite;
}

export function brightenSails(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material;
    if (Array.isArray(material) || !("color" in material)) return;
    const cloned = (material as THREE.MeshStandardMaterial).clone();
    const hsl = { h: 0, s: 0, l: 0 };
    cloned.color.getHSL(hsl);
    if (hsl.l > 0.45) cloned.color.set("#f8fbff");
    mesh.material = cloned;
  });
}

export function flashWhite(root: THREE.Object3D, on: boolean): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material;
    if (Array.isArray(material) || !("emissive" in material)) return;
    const matStd = material as THREE.MeshStandardMaterial;
    if (on) {
      matStd.emissive = new THREE.Color(0xffffff);
      matStd.emissiveIntensity = 0.85;
    } else {
      matStd.emissiveIntensity = 0;
    }
  });
}

export function makeShieldRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(11, 13.4, 36),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.3;
  return mesh;
}

export function makeAimLine(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 32),
    new THREE.MeshBasicMaterial({ color: 0xf5b73b, transparent: true, opacity: 0.62, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.22;
  return mesh;
}

export function makeOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color("#1496B8") },
      uDeep: { value: new THREE.Color("#0E7696") },
      uFoam: { value: new THREE.Color("#f4feff") },
      uChop: { value: 1 },
      uWarmth: { value: 0 },
      uSun: { value: new THREE.Vector3(0.46, 0.82, 0.28) },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform float uChop;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float w1 = sin(world.x * 0.072 + uTime * 0.95) * 0.22;
        float w2 = cos(world.z * 0.061 - uTime * 0.72) * 0.16;
        float w3 = sin((world.x * 0.9 + world.z * 1.1) * 0.11 + uTime * 1.18) * 0.09;
        float w4 = cos((world.x * 1.3 - world.z * 0.7) * 0.17 - uTime * 0.84) * 0.05;
        world.y += (w1 + w2 + w3 + w4) * uChop;
        float dx = cos(world.x * 0.072 + uTime * 0.95) * 0.016 + cos((world.x * 0.9 + world.z * 1.1) * 0.11 + uTime * 1.18) * 0.01;
        float dz = -sin(world.z * 0.061 - uTime * 0.72) * 0.01 + cos((world.x * 0.9 + world.z * 1.1) * 0.11 + uTime * 1.18) * 0.01;
        vNormalW = normalize(vec3(-dx, 1.0, -dz));
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform float uChop;
      uniform float uWarmth;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      uniform vec3 uSun;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      void main() {
        float waveA = sin(vWorld.x * 0.048 + uTime * 0.42) * 0.5 + cos(vWorld.z * 0.041 - uTime * 0.33) * 0.5;
        float waveB = sin((vWorld.x + vWorld.z) * 0.09 + uTime * 0.55);
        float waveC = cos((vWorld.x * 1.4 - vWorld.z) * 0.13 - uTime * 0.28);
        float facet = floor((waveA * 0.55 + waveB * 0.28 + waveC * 0.17) * 5.0) / 5.0;
        float depthMix = 0.58 + facet * 0.22 + waveA * 0.08;
        vec3 col = mix(uDeep, uShallow, clamp(depthMix, 0.0, 1.0));
        vec3 n = normalize(vNormalW);
        vec3 sun = normalize(uSun);
        float spec = pow(max(dot(reflect(-sun, n), vec3(0.0, 1.0, 0.0)), 0.0), 48.0);
        float sparkleSeed = hash(floor(vWorld.xz * 1.7) + floor(uTime * 7.0));
        float sparkle = step(0.986, sparkleSeed) * (0.35 + spec * 1.4);
        col += vec3(1.0, 0.96, 0.82) * (spec * 0.22 + sparkle * 0.55);
        float cloud = noise(vWorld.xz * 0.012 + vec2(uTime * 0.018, uTime * 0.011));
        cloud = smoothstep(0.52, 0.78, cloud);
        col *= 1.0 - cloud * 0.16;
        float crest = smoothstep(0.78, 0.96, waveA * 0.5 + 0.5) * 0.07 * uChop;
        col = mix(col, uFoam, crest);
        col += vec3(0.16, 0.06, 0.02) * uWarmth * (0.16 + facet * 0.1);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function tintShip(root: THREE.Object3D, color: number): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material;
    if (Array.isArray(material)) return;
    const cloned = material.clone() as THREE.MeshStandardMaterial;
    if (cloned.color) cloned.color.offsetHSL(0, 0.05, color === 0x7f1d1d ? -0.08 : 0);
    if (color === 0x7f1d1d && cloned.color) cloned.color.lerp(new THREE.Color(0x7f1d1d), 0.28);
    mesh.material = cloned;
  });
}

export function makeVolcano(): THREE.Group {
  const group = new THREE.Group();
  const basalt = mat(0x3f342e, 0.9);
  const ridge = mat(0x5a463c, 0.86);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(26, 34, 8), basalt);
  cone.position.y = 15;
  cone.castShadow = true;
  const shelfA = new THREE.Mesh(new THREE.ConeGeometry(18, 16, 7), ridge);
  shelfA.position.set(-10, 10, 6);
  shelfA.rotation.z = 0.18;
  shelfA.castShadow = true;
  const shelfB = new THREE.Mesh(new THREE.ConeGeometry(14, 18, 6), mat(0x2f2723, 0.92));
  shelfB.position.set(11, 12, -5);
  shelfB.rotation.z = -0.22;
  shelfB.castShadow = true;
  const shelfC = new THREE.Mesh(new THREE.DodecahedronGeometry(7, 0), ridge);
  shelfC.position.set(-4, 8, -12);
  const crater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.4, 8.6, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.45 }),
  );
  crater.position.y = 32.4;
  crater.scale.setScalar(1.25);
  const lavaA = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 14, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 1.1 }),
  );
  lavaA.position.set(3.2, 22, 8);
  lavaA.rotation.z = 0.28;
  lavaA.name = "lava-vein";
  const lavaB = lavaA.clone();
  lavaB.position.set(-6, 20, -4);
  lavaB.rotation.z = -0.34;
  const smoke = new THREE.Mesh(
    new THREE.SphereGeometry(6, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.32 }),
  );
  smoke.position.y = 42;
  smoke.name = "volcano-smoke";
  group.add(cone, shelfA, shelfB, shelfC, crater, lavaA, lavaB, smoke);
  return group;
}

export function makeWreckRibs(): THREE.Group {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(34, 1.6, 3.2), mat(0x5b3a22, 0.84));
  hull.position.set(0, 0.7, 0);
  hull.rotation.z = 0.34;
  hull.rotation.y = 0.22;
  hull.castShadow = true;
  const keel = new THREE.Mesh(new THREE.BoxGeometry(32, 1.2, 2.2), mat(0x3f2a1c, 0.88));
  keel.position.set(0.4, 0.4, 0);
  keel.rotation.z = 0.34;
  group.add(hull, keel);
  for (let i = 0; i < 9; i += 1) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(9.2 - i * 0.28, 0.48, 6, 16, Math.PI), mat(0xd6b27a, 0.68));
    rib.rotation.z = Math.PI;
    rib.rotation.y = 0.22;
    rib.position.set(i * 3.5 - 14, 5.6, 0.4);
    group.add(rib);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.64, 24, 6), mat(0x5b3a22, 0.8));
  mast.position.set(2, 11, 1);
  mast.rotation.z = 0.72;
  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xd6d3c9, side: THREE.DoubleSide, transparent: true, opacity: 0.72, flatShading: true }),
  );
  sail.position.set(5.4, 10.4, 1.2);
  sail.rotation.z = 0.5;
  sail.name = "tattered-sail";
  group.add(mast, sail);
  for (const [x, z] of [
    [-8, 4],
    [9, -3.4],
    [1, 5.2],
  ] as const) {
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf5b73b, emissiveIntensity: 0.95 }),
    );
    lantern.position.set(x, 3.4, z);
    lantern.name = "wreck-lantern";
    group.add(lantern);
  }
  return group;
}

export function makeWhirlpool(): THREE.Group {
  const group = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(18, 34, 36),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = 0.16;
  outer.name = "whirl-outer";
  const inner = new THREE.Mesh(
    new THREE.RingGeometry(6, 16, 28),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.2;
  inner.name = "whirl-inner";
  const eye = new THREE.Mesh(
    new THREE.CircleGeometry(5.4, 20),
    new THREE.MeshBasicMaterial({ color: 0x082f49, transparent: true, opacity: 0.72, depthWrite: false }),
  );
  eye.rotation.x = -Math.PI / 2;
  eye.position.y = 0.12;
  group.add(outer, inner, eye);
  return group;
}

export function makeBuoy(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 3.4, 8), mat(0xf5b73b, 0.45));
  body.position.y = 1.8;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf5b73b, emissiveIntensity: 0.9 }),
  );
  lamp.position.y = 4.1;
  group.add(body, lamp);
  return group;
}

export function makeKeg(): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 3.8, 12), mat(0x8a5a2b, 0.78));
  wood.position.y = 1.9;
  wood.castShadow = true;
  const bandA = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.16, 6, 16), mat(0x7f1d1d, 0.45));
  bandA.rotation.x = Math.PI / 2;
  bandA.position.y = 1.05;
  const bandB = bandA.clone();
  bandB.position.y = 2.75;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.28, 12), mat(0xb91c1c, 0.5));
  cap.position.y = 3.85;
  const fuse = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf97316, emissiveIntensity: 0.7 }),
  );
  fuse.position.set(0.2, 4.4, 0);
  fuse.rotation.z = 0.4;
  const danger = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 4.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  danger.rotation.x = -Math.PI / 2;
  danger.position.y = 0.18;
  danger.name = "keg-danger";
  group.add(wood, bandA, bandB, cap, fuse, danger);
  return group;
}

export function makeMuzzleFlash(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff4c2, transparent: true, opacity: 0.9, depthWrite: false }),
  );
}

export function makeSplinter(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.18, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.8, flatShading: true }),
  );
}

export function makeGoldSpark(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xf5b73b, transparent: true, opacity: 0.95, depthWrite: false }),
  );
}

export function makeGaleRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(4, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.32;
  return mesh;
}

export function dressShipClass(root: THREE.Object3D, shipClass: "sloop" | "brig" | "frigate"): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !("color" in mesh.material)) return;
    const cloned = (mesh.material as THREE.MeshStandardMaterial).clone();
    const hsl = { h: 0, s: 0, l: 0 };
    cloned.color.getHSL(hsl);
    if (hsl.l > 0.45) {
      if (shipClass === "brig") cloned.color.set("#fecaca");
      else if (shipClass === "frigate") cloned.color.set("#134e4a");
      else cloned.color.set("#f8fbff");
    } else if (shipClass === "frigate") {
      cloned.color.lerp(new THREE.Color("#f5b73b"), 0.18);
    } else if (shipClass === "brig") {
      cloned.color.lerp(new THREE.Color("#7f1d1d"), 0.16);
    }
    mesh.material = cloned;
  });
  const existing = root.getObjectByName("class-trim");
  if (existing) root.remove(existing);
  if (shipClass === "sloop") return;
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(shipClass === "frigate" ? 11.2 : 10.2, 0.28, 3.6),
    new THREE.MeshStandardMaterial({
      color: shipClass === "frigate" ? 0xf5b73b : 0xb91c1c,
      roughness: 0.4,
      metalness: 0.2,
      flatShading: true,
    }),
  );
  trim.position.y = 2.15;
  trim.name = "class-trim";
  root.add(trim);
  if (shipClass === "frigate") {
    const prow = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xf5b73b, roughness: 0.35, metalness: 0.35, flatShading: true }),
    );
    prow.rotation.z = -Math.PI / 2;
    prow.position.set(5.6, 1.6, 0);
    prow.name = "gold-prow";
    root.add(prow);
  }
}

export function makeMortarTarget(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(7, 10, 24),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.24;
  return mesh;
}

export function makeCurrentRibbon(length: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14, length),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.18;
  return mesh;
}

export function makeLighthouseBeam(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(7, 42, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.z = Math.PI / 2;
  mesh.position.set(28, 18, 9);
  mesh.name = "lighthouse-beam";
  return mesh;
}

export function makePalmCluster(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.add(tree(0, 0, 1.35), tree(3.2, 1.4, 1.05), tree(-2.4, 2.1, 0.9));
  group.position.set(x, 0, z);
  return group;
}

export function makeDock(): THREE.Group {
  const group = new THREE.Group();
  const plank = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 4.2), mat(0x8a5a2b, 0.82));
  plank.position.y = 1.15;
  const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 3.2, 6), mat(0x6b4423, 0.85));
  postA.position.set(-7, 0.6, 1.4);
  const postB = postA.clone();
  postB.position.set(7, 0.6, -1.4);
  group.add(plank, postA, postB);
  return group;
}

export function makeBird(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), mat(0xf8fafc, 0.5));
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.7), mat(0xe2e8f0, 0.5));
  wingL.position.set(-1.1, 0.1, 0);
  const wingR = wingL.clone();
  wingR.position.x = 1.1;
  group.add(body, wingL, wingR);
  return group;
}

export function makeRelicRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(13, 17.5, 36),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.22;
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(20, 22.4, 36),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  outer.rotation.x = -Math.PI / 2;
  mesh.add(outer);
  return mesh;
}

export function makeMine(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x7f1d1d, emissiveIntensity: 0.35 }),
  );
  body.position.y = 1.4;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(6, 8.2, 20),
    new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.2;
  group.add(body, ring);
  return group;
}

export function makeCaptureRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(16, 20, 28),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.28;
  return mesh;
}

export function makeBossAura(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(10, 13.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xf5b73b, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.26;
  mesh.name = "boss-aura";
  return mesh;
}

export function makeCitadelArch(): THREE.Group {
  const group = new THREE.Group();
  const left = new THREE.Mesh(new THREE.BoxGeometry(6, 22, 6), mat(0x334155, 0.8));
  left.position.set(-10, 11, 0);
  const right = left.clone();
  right.position.x = 10;
  const top = new THREE.Mesh(new THREE.BoxGeometry(26, 5, 6), mat(0x1e293b, 0.75));
  top.position.y = 23;
  const brazier = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.9 }),
  );
  brazier.position.set(0, 26, 0);
  group.add(left, right, top, brazier);
  return group;
}

export function makeSeaStack(): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(4, 6.5, 18, 6), mat(0x3f3f46, 0.88));
  mesh.position.y = 8;
  mesh.castShadow = true;
  return mesh;
}

export function makeEmber(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, depthWrite: false }),
  );
}

export function makeMistRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(18, 26, 24),
    new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.3;
  return mesh;
}

export function makeBrazier(): THREE.Group {
  const group = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 3.2, 6), mat(0x44403c, 0.8));
  stand.position.y = 1.6;
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1 }),
  );
  flame.position.y = 3.6;
  group.add(stand, flame);
  return group;
}

export function makeSkullBanner(): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 12, 6), mat(0x44403c, 0.8));
  pole.position.y = 6;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), mat(0x111827, 0.7));
  flag.position.set(2.1, 10.2, 0);
  group.add(pole, flag);
  return group;
}

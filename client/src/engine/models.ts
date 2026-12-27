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
    new THREE.RingGeometry(radius * 0.9, radius * 1.22, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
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
      uShallow: { value: new THREE.Color("#1494B4") },
      uDeep: { value: new THREE.Color("#0E7696") },
      uFoam: { value: new THREE.Color("#f4feff") },
      uChop: { value: 1 },
    },
    vertexShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform float uChop;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y += (sin(world.x * 0.05 + uTime * 0.9) * 0.16 + cos(world.z * 0.04 + uTime * 0.7) * 0.12) * uChop;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform float uChop;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      void main() {
        float wave = sin(vWorld.x * 0.035 + uTime * 0.45) * 0.5 + cos(vWorld.z * 0.028 - uTime * 0.32) * 0.5;
        float facet = sin(vWorld.x * 0.11) * cos(vWorld.z * 0.09 + uTime * 0.2);
        vec3 col = mix(uDeep, uShallow, 0.62 + wave * 0.18 + facet * 0.05);
        float arc = abs(sin(length(vWorld.xz) * 0.045 - uTime * 0.55));
        float foam = smoothstep(0.94, 0.997, arc) * 0.08 * uChop;
        col = mix(col, uFoam, foam);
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
  const cone = new THREE.Mesh(new THREE.ConeGeometry(28, 36, 7), mat(0x4b3a32, 0.88));
  cone.position.y = 16;
  cone.castShadow = true;
  const crater = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 9, 3, 8),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.7 }),
  );
  crater.position.y = 33;
  const smoke = new THREE.Mesh(
    new THREE.SphereGeometry(6, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.35 }),
  );
  smoke.position.y = 42;
  group.add(cone, crater, smoke);
  return group;
}

export function makeWreckRibs(): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 6; i += 1) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(8 - i * 0.4, 0.45, 5, 10, Math.PI), mat(0x6b4a2b, 0.8));
    rib.rotation.z = Math.PI;
    rib.position.set(i * 4.2 - 10, 2.4, 0);
    group.add(rib);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 16, 6), mat(0x5b3a22, 0.8));
  mast.position.set(2, 6, 1);
  mast.rotation.z = 0.5;
  group.add(mast);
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

export function makeKeg(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.6, 3.8, 10),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xf97316, emissiveIntensity: 0.85 }),
  );
  mesh.position.y = 1.9;
  return mesh;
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
    new THREE.PlaneGeometry(6, length),
    new THREE.MeshBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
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
    new THREE.RingGeometry(8, 11.5, 28),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.22;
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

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
    new THREE.RingGeometry(radius * 0.92, radius * 1.18, 18),
    new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
  return mesh;
}

function tree(x: number, z: number, scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.38 * scale, 2.2 * scale, 5), mat(0x7a4a24, 0.9));
  trunk.position.y = 1.1 * scale;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.7 * scale, 3.6 * scale, 6), mat(0x2f8a3c, 0.7));
  crown.position.y = 3.4 * scale;
  trunk.castShadow = true;
  crown.castShadow = true;
  group.add(trunk, crown);
  group.position.set(x, 1.4, z);
  return group;
}

export function makeIsland(radius: number, reef: boolean): THREE.Group {
  const group = new THREE.Group();
  group.add(foamRing(radius));
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius * 1.08, 2.2, 8),
    mat(reef ? 0xcbb892 : 0xe8c98a, 0.92),
  );
  sand.position.y = 0.7;
  sand.receiveShadow = true;
  sand.castShadow = true;
  group.add(sand);
  if (!reef) {
    const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.46, 0), mat(0x3f9a4a, 0.72));
    hill.position.set(-radius * 0.16, 3.1, -radius * 0.08);
    hill.scale.y = 0.62;
    hill.castShadow = true;
    const ridge = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.34, 0), mat(0x4caf58, 0.7));
    ridge.position.set(radius * 0.28, 2.8, -radius * 0.16);
    ridge.scale.y = 0.64;
    ridge.castShadow = true;
    group.add(hill, ridge, tree(radius * 0.22, radius * 0.18, 0.9), tree(-radius * 0.3, -radius * 0.12, 0.75));
  } else {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.42, 0), mat(0x6b7280, 0.86));
    rock.position.y = 2.1;
    rock.castShadow = true;
    const rockB = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.26, 0), mat(0x4b5563, 0.86));
    rockB.position.set(radius * 0.28, 1.6, radius * 0.1);
    rockB.castShadow = true;
    group.add(rock, rockB);
  }
  return group;
}

export function makeHarbor(): THREE.Group {
  const group = makeIsland(32, false);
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

export function makeFort(models: ModelBank, radius: number): THREE.Group {
  const group = makeIsland(radius, false);
  const keep = new THREE.Mesh(new THREE.BoxGeometry(8.5, 7.2, 8.5), mat(0xd6dde6, 0.7));
  keep.position.y = 6.2;
  keep.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 3.4, 4), mat(0xef4444, 0.55));
  roof.position.y = 11.4;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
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
  pole.position.set(0, 14.2, 0);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide, flatShading: true }),
  );
  flag.position.set(1.4, 16.1, 0);
  const barBg = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 1.1),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.8 }),
  );
  barBg.position.set(0, 18.4, 0);
  const bar = new THREE.Mesh(
    new THREE.PlaneGeometry(13.2, 0.7),
    new THREE.MeshBasicMaterial({ color: 0x34d399 }),
  );
  bar.position.set(0, 18.4, 0.05);
  bar.name = "hp-bar";
  group.add(keep, roof, gate, wallA, wallB, wallC, cannonA, cannonB, pole, flag, barBg, bar);
  return group;
}

export function makeWake(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 7),
    new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(1.8, 0.7, 1);
  mesh.position.y = 0.12;
  return mesh;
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
      uShallow: { value: new THREE.Color("#1aa0b8") },
      uDeep: { value: new THREE.Color("#0e6f8e") },
      uFoam: { value: new THREE.Color("#e8fbff") },
    },
    vertexShader: `
      varying vec3 vWorld;
      uniform float uTime;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.y += sin(world.x * 0.05 + uTime * 0.9) * 0.16 + cos(world.z * 0.04 + uTime * 0.7) * 0.12;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uFoam;
      void main() {
        float wave = sin(vWorld.x * 0.035 + uTime * 0.45) * 0.5 + cos(vWorld.z * 0.028 - uTime * 0.32) * 0.5;
        vec3 col = mix(uDeep, uShallow, 0.58 + wave * 0.16);
        float glint = pow(max(0.0, sin(vWorld.x * 0.08 + vWorld.z * 0.05 + uTime * 0.7)), 18.0);
        col = mix(col, uFoam, glint * 0.08);
        gl_FragColor = vec4(col, 1.0);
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

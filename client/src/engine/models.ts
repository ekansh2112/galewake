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
  ship: 16,
  boat: 11,
  cannon: 4.2,
  wall: 10,
  gate: 12,
  barrel: 3.2,
  chest: 3.4,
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
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
  const sail = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.55 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5b73b, roughness: 0.4 });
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

export function makeIsland(radius: number, reef: boolean): THREE.Group {
  const group = new THREE.Group();
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.12, 2.4, 7),
    new THREE.MeshStandardMaterial({ color: reef ? 0xc4b59a : 0xe8c98a, roughness: 0.9 }),
  );
  sand.position.y = 0.6;
  sand.receiveShadow = true;
  group.add(sand);
  if (!reef) {
    const hill = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius * 0.62, 0),
      new THREE.MeshStandardMaterial({ color: 0x3f9a4a, roughness: 0.75, flatShading: true }),
    );
    hill.position.y = 3.2;
    hill.castShadow = true;
    group.add(hill);
    const palm = new THREE.Mesh(
      new THREE.ConeGeometry(1.4, 3.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x2f7d3a, flatShading: true }),
    );
    palm.position.set(radius * 0.28, 4.4, radius * 0.1);
    group.add(palm);
  } else {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(radius * 0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0x6b7280, flatShading: true }),
    );
    rock.position.y = 2.2;
    rock.castShadow = true;
    group.add(rock);
  }
  return group;
}

export function makeHarbor(): THREE.Group {
  const group = makeIsland(30, false);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.6, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
  );
  tower.position.set(-6, 10, 4);
  tower.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444 }),
  );
  stripe.position.set(-6, 13.2, 4);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(3.1, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444 }),
  );
  cap.position.set(-6, 18.4, 4);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf5b73b, emissiveIntensity: 0.6 }),
  );
  lamp.position.set(-6, 16.2, 4);
  group.add(tower, stripe, cap, lamp);
  return group;
}

export function makeWake(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 8),
    new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.12;
  return mesh;
}

export function makeShieldRing(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(10, 12.2, 32),
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.3;
  return mesh;
}

export function makeAimLine(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 28),
    new THREE.MeshBasicMaterial({ color: 0xf5b73b, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.2;
  return mesh;
}

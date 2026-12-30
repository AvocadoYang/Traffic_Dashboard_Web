import * as THREE from "three";
import type { BuiltinModel } from "./vehicleModels";
import { REFLECT_LAYER, RenderQuality } from "./renderQuality";
import {
  bakeLookGeometry,
  kenmecTexture,
  lightBand,
  LookKind,
  LOOKS,
  lookColor,
  numberTexture,
  patchLookMaterial,
  screenTexture,
  stamp,
} from "./vehicleLook";

/**
 * 內建的車 (叉車、MiR、SW15) 換成擬真外觀的「樣板」: Vehicle3D 每台車複製一份 (幾何共用、材質各自一份)。
 * 頂點裡的外觀 (vehicleLook) 每個模型只烤一次, 精緻、流暢共用; 精緻另外加印字和燈帶 (位置同登入頁影片)。
 */

const KIND: Record<BuiltinModel, LookKind> = { forklift: "forklift", m68: "m68", mir250: "mir" };

/** 樣板: 模型 + 精緻時車號要印在哪 (叉車兩側; 每台車的號碼不一樣, 由 Vehicle3D 自己貼) */
export type LookTemplate = { scene: THREE.Object3D; numberSlots: THREE.BufferGeometry[] };

const baked = new WeakMap<THREE.Object3D, THREE.Object3D>();
const templates = new WeakMap<THREE.Object3D, Partial<Record<RenderQuality, LookTemplate>>>();

const bakedOf = (scene: THREE.Object3D, kind: BuiltinModel) => {
  let b = baked.get(scene);
  if (!b) {
    b = scene.clone(true);
    b.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry = bakeLookGeometry(mesh.geometry, KIND[kind], mesh.name);
    });
    baked.set(scene, b);
  }
  return b;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** 印在車上的字: 白字印在清漆底下 (跟車漆一樣有反光) */
const decalMaterial = (map: THREE.Texture, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({
    map,
    transparent: true,
    roughness: 0.34,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    depthWrite: false,
    ...extra,
  });

let shared: { kenmec: THREE.Material; screen: THREE.Material; led: THREE.Material } | null = null;
const sharedMaterials = () => {
  if (!shared) {
    const scr = screenTexture(0.5);
    const led = LOOKS.ledBlue;
    shared = {
      kenmec: decalMaterial(kenmecTexture("#ffffff", 0.5)),
      screen: new THREE.MeshStandardMaterial({
        map: scr,
        emissiveMap: scr,
        emissive: 0xffffff,
        emissiveIntensity: 0.8,
        roughness: 0.12,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        depthWrite: false,
      }),
      led: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: lookColor(led), emissiveIntensity: led.glow, roughness: led.roughness }),
    };
  }
  return shared;
};

/** 印字的位置 (同登入頁影片 scene.ts): 叉車外殼車尾、SW15 和 MiR 兩側長邊; 叉車塔柱的螢幕; MiR 的燈帶 */
const addDecals = (model: THREE.Object3D, kind: BuiltinModel): THREE.BufferGeometry[] => {
  const m = sharedMaterials();
  const add = (o: THREE.Object3D) => model.add(o);
  try {
    if (kind === "forklift") {
      add(stamp(model, V(2.5, 0.98, 0), V(-1, 0, 0), V(0.46, 0.092, 0.4), m.kenmec).mesh);
      add(stamp(model, V(2.5, 1.68, 0), V(-1, 0, 0), V(0.2, 0.15, 0.3), m.screen).mesh);
      return [1, -1].map((s) => stamp(model, V(0.58, 0.76, 2 * s), V(0, 0, -s), V(0.2, 0.15, 0.4), m.kenmec).mesh.geometry);
    }
    if (kind === "m68") {
      for (const s of [1, -1]) add(stamp(model, V(0, 0.33, 2 * s), V(0, 0, -s), V(0.5, 0.1, 0.3), m.kenmec).mesh);
    } else {
      for (const s of [1, -1]) add(stamp(model, V(0.08, 0.252, 2 * s), V(0, 0, -s), V(0.2, 0.04, 0.2), m.kenmec).mesh);
      add(lightBand(model, m.led).mesh);
    }
  } catch (e) {
    // 模型換過 (例如重新產生), 印字的位置打不到: 少印字而已
    console.warn("3D 車身印字失敗:", e);
  }
  return [];
};

export const lookTemplate = (scene: THREE.Object3D, kind: BuiltinModel, quality: RenderQuality): LookTemplate => {
  let byQuality = templates.get(scene);
  if (!byQuality) templates.set(scene, (byQuality = {}));
  const cached = byQuality[quality];
  if (cached) return cached;
  const model = bakedOf(scene, kind).clone(true);
  const high = quality === "high";
  const material = high
    ? patchLookMaterial(new THREE.MeshPhysicalMaterial({ clearcoat: 1 }), "high")
    : patchLookMaterial(new THREE.MeshStandardMaterial(), "low");
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = material;
  });
  const numberSlots = high ? addDecals(model, kind) : [];
  if (high) {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const decal = mesh.material !== material;
      mesh.castShadow = !decal;
      mesh.receiveShadow = true;
      mesh.layers.enable(REFLECT_LAYER);
    });
  }
  const t = { scene: model, numberSlots };
  byQuality[quality] = t;
  return t;
};

/** 車號: 車名最後一段數字 (去掉前面的 0, 最多三位), 沒有數字不印 */
export const vehicleNumber = (id: string) => {
  const digits = id.match(/\d+/g)?.pop();
  if (!digits) return null;
  return (digits.replace(/^0+(?=\d)/, "") || "0").slice(-3);
};

/** 一台車的車號貼花材質 (每台車自己一張貼圖, 車拿掉時要 dispose) */
export const numberDecalMaterial = (n: string) =>
  decalMaterial(numberTexture(n, 0.5), { clearcoat: 0.35, clearcoatRoughness: 0.3, roughness: 0.45 });

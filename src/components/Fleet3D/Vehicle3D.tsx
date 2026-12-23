import { FC, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, useCursor, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ForkliftRig, rigForklift } from "./forkliftRig";
import { ALERT_BODY, ALERT_BUMPER, ALERT_FORK, ALERT_SCAN_AROUND, ALERT_SCAN_FRONT, ALERT_SCAN_REAR } from "./alerts";
import { VehicleSource, emptyFrame } from "./frame";
import { CARTON_SIZE, PALLET_HEIGHT, PALLET_OFFSET } from "./dimensions";
import { cargoMaterials, hitMaterial, unitBox, usePalletGeometry } from "./models";
import { VehicleModel } from "./vehicleModels";
import { useBlinkFrames } from "./Scene3D";
import { lowDetailOf } from "./lowDetail";
import { isDrag } from "./pick";
import { REFLECT_LAYER, useStage } from "./renderQuality";
import { lookTemplate, numberDecalMaterial, vehicleNumber } from "./lookTemplate";
import { repatchLook } from "./vehicleLook";

/**
 * 3D 場景裡的一台車: 模型 (叉車、MiR、SW15 或車型上傳的, 見 vehicleModels)、貨、地上的影子和色圈、名稱標籤。
 *
 * 位置不經過 React: 每一幀向 source 問一次這台車現在的樣子 (即時資料、模擬回放各自實作),
 * 直接改 three.js 物件。
 *
 * 內建的車是實車的外觀 (lookTemplate, 同登入頁影片); 精緻畫質再加清漆反光、車身印字、車號, 車和貨會投影子、
 * 出現在地板倒影裡, 深色地板上的色圈會發光。
 */

/** 點選範圍至少這麼大 (公尺): MiR 這類小車在全景只有十幾個像素, 太難點 */
const MIN_HIT = 1.2;

/** 告警閃的顏色、一秒閃幾次; 光達告警在車頭前 / 車尾後畫多長 (公尺) */
const ALERT_COLOR = "#ff2d2d";
const ALERT_HZ = 1.5;
const SCAN_DEPTH = 1.2;
/** 防撞邊條那一圈: 離車身多遠、多高 (公尺); 地上再一圈寬的, 從上面看也看得到 */
const BUMPER_GAP = 0.03;
const BUMPER_HEIGHT = 0.12;
const BUMPER_THICK = 0.04;
const BUMPER_GLOW = 0.25;

let blobTexture: THREE.Texture | null = null;
/** 車底下的柔和影子 (不用即時陰影: 地圖可能上百公尺, 陰影貼圖蓋不住) */
const getBlobTexture = () => {
  if (blobTexture) return blobTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,0.45)");
  g.addColorStop(0.55, "rgba(0,0,0,0.25)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blobTexture = new THREE.CanvasTexture(canvas);
  return blobTexture;
};

/** 車身: 模型、會動的牙叉、這台車自己的材質 (淡化時改透明度, 不影響別台), 範圍 (模型座標) */
type Body = {
  object: THREE.Object3D;
  rig: ForkliftRig | null;
  materials: THREE.Material[];
  box: THREE.Box3;
  /** 牙叉 (SW15 是擋塊、側導) 上蓋的一層紅色 (跟著牙叉升降), 牙叉相關的告警時閃; 都沒有的車是空的 */
  forkFlash: THREE.Object3D[];
  /** 貨放在哪 (模型座標) 和紙箱多大; 叉車的貨是棧板 + 紙箱, 會跟著牙叉升降; 其他車是車頂上一箱 */
  cargo: { x: number; y: number; size: [number, number, number]; pallet: boolean };
  /** 每個網格 (含告警的那層) 原本的幾何; 遠的時候換成簡化版 (lowDetail) */
  lod: { mesh: THREE.Mesh; high: THREE.BufferGeometry }[];
  /** 這台車自己的貼圖 (車號), 車拿掉時要還 */
  textures: THREE.Texture[];
};

/** 車離鏡頭多遠 (公尺) 改用簡化的模型; 拉近要到 LOD_NEAR 才換回來, 在邊界上不會一直換 */
const LOD_FAR = 28;
const LOD_NEAR = 24;

type Props = {
  id: string;
  source: VehicleSource;
  /**
   * 車的位置在模型的哪裡: 即時資料是叉臂根部 (同 2D 地圖), 模擬的車位置是車身中心
   */
  anchor?: "root" | "center";
  label?: ReactNode;
  /** 標籤只在游標指著車的時候顯示 (首頁 3D 預設不一直顯示標籤) */
  labelOnHover?: boolean;
  selected?: boolean;
  onSelect?: (id: string) => void;
};

const VehicleShell: FC<Props & { body: Body; fitLength?: number }> = ({
  id,
  source,
  body,
  fitLength,
  anchor = "root",
  label,
  labelOnHover = false,
  selected = false,
  onSelect,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const cargoRef = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const palletGeometry = usePalletGeometry();
  const { quality, dark } = useStage();
  const high = quality === "high";
  const cargoLook = cargoMaterials(quality);
  // 精緻、深色地板: 色圈用加亮的方式畫, 像地上一圈光 (淺色地板上加亮看不到, 照舊)
  const glowRing = high && dark;
  const ringMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#888888",
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        ...(glowRing ? { blending: THREE.AdditiveBlending, toneMapped: false } : {}),
      }),
    [glowRing],
  );
  const frame = useMemo(emptyFrame, []);
  const appliedInit = () => ({ lift: Number.NaN, dim: false, ring: "", alert: 0, far: false, lowApplied: false, body, ringMaterial });
  const applied = useRef(appliedInit());
  /** 上一幀的位置: 還在變 (車在走、牙叉在動) 就要求下一幀 */
  const last = useRef({ x: Number.NaN, y: 0, yaw: 0, loaded: false });
  const invalidate = useThree((s) => s.invalidate);
  const blink = useBlinkFrames();
  const alertMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: ALERT_COLOR,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
      }),
    [],
  );
  const bumperRef = useRef<THREE.Group>(null);
  const bodyLit = useRef(false);
  const scanFrontRef = useRef<THREE.Mesh>(null);
  const scanRearRef = useRef<THREE.Mesh>(null);
  const scanAroundRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  useEffect(() => () => ringMaterial.dispose(), [ringMaterial]);
  useEffect(() => () => alertMaterial.dispose(), [alertMaterial]);
  useEffect(() => {
    for (const o of body.forkFlash) (o as THREE.Mesh).material = alertMaterial;
  }, [body, alertMaterial]);

  const { box, cargo } = body;
  const length = box.max.x - box.min.x;
  const halfW = Math.max(-box.min.z, box.max.z);
  const height = box.max.y;
  const offsetX = anchor === "center" ? -(box.min.x + box.max.x) / 2 : 0;
  const centerX = (box.min.x + box.max.x) / 2 + offsetX;
  const footprint = Math.max(length, halfW * 2);
  const scale = fitLength ? fitLength / length : 1;
  // 標籤在車頂或車上的貨上面 (牙叉升起來時就不管了)
  const labelY = Math.max(height, cargo.y + (cargo.pallet ? PALLET_HEIGHT : 0) + cargo.size[1]) * scale + 0.35;

  useFrame(({ clock, camera }) => {
    const group = groupRef.current;
    if (!group) return;
    const shown = source(id, frame);
    // drei 的 Html 不看 3D 物件的 visible, 車不畫時標籤要自己藏
    const label = labelRef.current;
    const visibility = shown ? "visible" : "hidden";
    if (label && label.style.visibility !== visibility) label.style.visibility = visibility;
    group.visible = shown;
    if (!shown) return;
    group.position.set(frame.x, 0, -frame.y);
    group.rotation.y = frame.yaw;
    const prev = last.current;
    if (frame.x !== prev.x || frame.y !== prev.y || frame.yaw !== prev.yaw || frame.loaded !== prev.loaded) {
      prev.x = frame.x;
      prev.y = frame.y;
      prev.yaw = frame.yaw;
      prev.loaded = frame.loaded;
      invalidate();
    }

    // 換了模型或材質 (例如切換畫質): 新的模型是原狀, 牙叉、淡化、告警都要重新套
    if (applied.current.body !== body || applied.current.ringMaterial !== ringMaterial) applied.current = appliedInit();
    const done = applied.current;
    // 遠的時候換簡化的模型 (簡化版第一次要算一下, 算好之前照用原本的, 之後每一幀再試)
    const far = camera.position.distanceTo(group.position) > (done.far ? LOD_NEAR : LOD_FAR) * scale;
    if (far !== done.far || (far && !done.lowApplied)) {
      let all = true;
      for (const it of body.lod) {
        const low = far ? lowDetailOf(it.high, invalidate) : null;
        if (far && !low) all = false;
        it.mesh.geometry = low ?? it.high;
      }
      done.far = far;
      done.lowApplied = all;
      invalidate();
    }
    const lift = body.rig ? frame.lift : 0;
    if (!(Math.abs(lift - done.lift) < 0.0005)) {
      body.rig?.setLift(lift);
      done.lift = lift;
      invalidate();
    }
    if (cargoRef.current) {
      cargoRef.current.visible = frame.loaded;
      cargoRef.current.position.y = lift;
    }
    if (frame.ring !== done.ring) {
      ringMaterial.color.set(frame.ring);
      done.ring = frame.ring;
    }
    if (frame.dim !== done.dim) {
      for (const m of body.materials) {
        m.transparent = frame.dim;
        m.opacity = frame.dim ? 0.15 : 1;
        m.depthWrite = !frame.dim;
        m.needsUpdate = true;
      }
      ringMaterial.opacity = frame.dim ? 0.2 : 0.75;
      done.dim = frame.dim;
    }

    // 告警: 對應的部位一閃一閃 (沒有牙叉的車, 牙叉的告警閃整台)
    let alert = frame.alert;
    if (alert & ALERT_FORK && !body.forkFlash.length) alert = (alert & ~ALERT_FORK) | ALERT_BODY;
    const pulse = alert ? 0.5 + 0.5 * Math.sin(clock.elapsedTime * ALERT_HZ * 2 * Math.PI) : 0;
    if (alert !== done.alert) {
      if (bumperRef.current) bumperRef.current.visible = !!(alert & ALERT_BUMPER);
      if (scanFrontRef.current) scanFrontRef.current.visible = !!(alert & ALERT_SCAN_FRONT);
      if (scanRearRef.current) scanRearRef.current.visible = !!(alert & ALERT_SCAN_REAR);
      if (scanAroundRef.current) scanAroundRef.current.visible = !!(alert & ALERT_SCAN_AROUND);
      for (const o of body.forkFlash) o.visible = !!(alert & ALERT_FORK);
      done.alert = alert;
    }
    if (alert) {
      alertMaterial.opacity = 0.15 + 0.65 * pulse;
      blink();
    }
    if (alert & ALERT_BODY || bodyLit.current) {
      bodyLit.current = !!(alert & ALERT_BODY);
      for (const m of body.materials) {
        const e = (m as THREE.MeshStandardMaterial).emissive;
        if (e) e.setStyle(ALERT_COLOR).multiplyScalar(alert & ALERT_BODY ? 0.8 * pulse : 0);
      }
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <group scale={scale}>
        <group position-x={offsetX}>
          <primitive object={body.object} />
          <group ref={cargoRef} visible={false}>
            <group position={[cargo.x, cargo.y, 0]}>
              {cargo.pallet && (
                <mesh
                  geometry={palletGeometry}
                  material={cargoLook.pallet}
                  castShadow={high}
                  receiveShadow={high}
                  layers-mask={high ? REFLECT_MASK : 1}
                />
              )}
              <mesh
                geometry={unitBox}
                material={cargoLook.carton}
                scale={cargo.size}
                position-y={(cargo.pallet ? PALLET_HEIGHT : 0) + cargo.size[1] / 2}
                castShadow={high}
                receiveShadow={high}
                layers-mask={high ? REFLECT_MASK : 1}
              />
            </group>
          </group>
        </group>
        {/* 告警: 防撞邊條是車底一圈 (車身外一圈矮牆 + 地上一圈寬的); 光達是車頭前、車尾後、四周的地上 (平常藏著) */}
        <group ref={bumperRef} visible={false} position-x={offsetX}>
          {[
            [box.max.x + BUMPER_GAP, 0, BUMPER_THICK, halfW * 2 + BUMPER_GAP * 2],
            [box.min.x - BUMPER_GAP, 0, BUMPER_THICK, halfW * 2 + BUMPER_GAP * 2],
            [(box.min.x + box.max.x) / 2, halfW + BUMPER_GAP, length + BUMPER_GAP * 2, BUMPER_THICK],
            [(box.min.x + box.max.x) / 2, -halfW - BUMPER_GAP, length + BUMPER_GAP * 2, BUMPER_THICK],
          ].map(([x, z, sx, sz], i) => (
            <mesh
              key={i}
              geometry={unitBox}
              material={alertMaterial}
              position={[x, BUMPER_HEIGHT / 2 + 0.02, z]}
              scale={[sx, BUMPER_HEIGHT, sz]}
            />
          ))}
          {[
            [box.max.x + BUMPER_GLOW / 2, 0, BUMPER_GLOW, halfW * 2 + BUMPER_GLOW * 2],
            [box.min.x - BUMPER_GLOW / 2, 0, BUMPER_GLOW, halfW * 2 + BUMPER_GLOW * 2],
            [(box.min.x + box.max.x) / 2, halfW + BUMPER_GLOW / 2, length, BUMPER_GLOW],
            [(box.min.x + box.max.x) / 2, -halfW - BUMPER_GLOW / 2, length, BUMPER_GLOW],
          ].map(([x, z, sx, sz], i) => (
            <mesh key={`glow${i}`} geometry={unitBox} material={alertMaterial} position={[x, 0.012, z]} scale={[sx, 0.004, sz]} renderOrder={3} />
          ))}
        </group>
        <mesh
          ref={scanFrontRef}
          visible={false}
          material={alertMaterial}
          position={[box.max.x + offsetX + SCAN_DEPTH / 2, 0.008, 0]}
          rotation-x={-Math.PI / 2}
          renderOrder={3}
        >
          <planeGeometry args={[SCAN_DEPTH, halfW * 2.4]} />
        </mesh>
        <mesh
          ref={scanRearRef}
          visible={false}
          material={alertMaterial}
          position={[box.min.x + offsetX - SCAN_DEPTH / 2, 0.008, 0]}
          rotation-x={-Math.PI / 2}
          renderOrder={3}
        >
          <planeGeometry args={[SCAN_DEPTH, halfW * 2.4]} />
        </mesh>
        <mesh
          ref={scanAroundRef}
          visible={false}
          material={alertMaterial}
          position={[centerX, 0.008, 0]}
          rotation-x={-Math.PI / 2}
          renderOrder={3}
        >
          <ringGeometry args={[footprint * 0.62, footprint * 0.62 + SCAN_DEPTH, 64]} />
        </mesh>
        {/* 影子、色圈畫在車身範圍的中心 */}
        <mesh position={[centerX, 0.004, 0]} rotation-x={-Math.PI / 2} renderOrder={1}>
          <planeGeometry args={[length * 1.15, halfW * 2.4]} />
          <meshBasicMaterial map={getBlobTexture()} transparent depthWrite={false} />
        </mesh>
        <mesh position={[centerX, 0.006, 0]} rotation-x={-Math.PI / 2} material={ringMaterial} renderOrder={2}>
          <ringGeometry args={[footprint * 0.56, footprint * (selected ? 0.66 : 0.6), 64]} />
        </mesh>
        <mesh
          position={[centerX, Math.max(height, MIN_HIT) / 2, 0]}
          material={hitMaterial}
          userData={{ pick: "vehicle" }}
          onClick={(e) => {
            if (isDrag(e)) return;
            e.stopPropagation();
            onSelect?.(id);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={[Math.max(length, MIN_HIT), Math.max(height, MIN_HIT), Math.max(halfW * 2, MIN_HIT)]} />
        </mesh>
      </group>
      {label && (!labelOnHover || hovered) && (
        <Html
          ref={labelRef}
          // 第一幀還不知道車在哪, 先藏著 (之後每一幀照車有沒有畫)。
          // 標籤不能擋到底下的車: drei 的 pointerEvents 屬性只在 transform 模式有用, 直接寫在 style
          style={{ visibility: "hidden", pointerEvents: "none" }}
          position={[centerX * scale, labelY, 0]}
          center
          zIndexRange={[20, 0]}
        >
          {label}
        </Html>
      )}
    </group>
  );
};

/** 一般圖層 + 地板倒影那層 */
const REFLECT_MASK = 1 | (1 << REFLECT_LAYER);

/** 每台車複製一份模型: 幾何共用, 材質各自一份 (淡化時改透明度, 不影響別台) */
const cloneWithOwnMaterials = (scene: THREE.Object3D) => {
  const object = scene.clone(true);
  const own = new Map<THREE.Material, THREE.Material>();
  const ownOf = (material: THREE.Material) => {
    let m = own.get(material);
    if (!m) {
      // 讀頂點外觀的材質 clone 之後要再接一次 shader (vehicleLook)
      m = repatchLook(material.clone());
      own.set(material, m);
    }
    return m;
  };
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(ownOf) : ownOf(mesh.material);
  });
  return { object, materials: [...own.values()] };
};

/** 底下每個網格蓋一層一樣形狀的 (材質之後換成告警色), 跟著原本的網格動 */
const addFlashOverlays = (root: THREE.Object3D) => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  return meshes.map((m) => {
    const overlay = new THREE.Mesh(m.geometry);
    overlay.visible = false;
    overlay.renderOrder = 4;
    overlay.scale.setScalar(1.002);
    m.add(overlay);
    return overlay;
  });
};

/** 名稱 (或 glb-editor 的分群) 是 name 的節點, 不往裡面找 */
const findParts = (model: THREE.Object3D, name: string) => {
  const out: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D) => {
    if ((typeof o.userData.group === "string" ? o.userData.group : o.name) === name && o !== model) out.push(o);
    else o.children.forEach(visit);
  };
  visit(model);
  return out;
};

const boxOf = (parts: THREE.Object3D[], space: THREE.Object3D) => {
  const box = new THREE.Box3();
  const toSpace = space.matrixWorld.clone().invert();
  for (const p of parts) box.union(new THREE.Box3().setFromObject(p).applyMatrix4(toSpace));
  return box;
};

/** M68 (SW15) 的貨放在車頂的滾筒上: 滾筒頂的高度、一箱貨多大 (公尺, 模型座標) */
const M68_DECK_Y = 0.49;
const M68_CARGO: [number, number, number] = [1.0, 0.45, 1.1];

/**
 * 模型 -> 車身。內建的模型照 scripts/vehicle-models 的約定 (原點、車頭朝 +x);
 * 上傳的模型擺正: 有牙叉的原點放叉臂根部 (牙叉朝 -x, 同內建的叉車), 其他放車身中心, 底部貼地。
 * yaw 是車型設定的「轉幾度才是車頭朝前」。
 * high: 精緻 (上傳的模型也投影子、進倒影); number: 精緻時印在叉車兩側的車號 (numberSlots 是位置)
 */
const buildBody = (
  scene: THREE.Object3D,
  kind: VehicleModel["kind"],
  yawDeg: number,
  high: boolean,
  number: { slots: THREE.BufferGeometry[]; text: string | null },
): Body => {
  const { object, materials } = cloneWithOwnMaterials(scene);
  const textures: THREE.Texture[] = [];
  if (high && kind === "custom") {
    object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.enable(REFLECT_LAYER);
    });
  }
  if (number.text && number.slots.length) {
    const material = numberDecalMaterial(number.text);
    materials.push(material);
    if (material.map) textures.push(material.map);
    for (const g of number.slots) {
      const mesh = new THREE.Mesh(g, material);
      mesh.renderOrder = 2;
      mesh.layers.enable(REFLECT_LAYER);
      object.add(mesh);
    }
  }
  const model = new THREE.Group();
  model.add(object);
  object.rotation.y = THREE.MathUtils.degToRad(yawDeg);
  model.updateMatrixWorld(true);
  const rig = rigForklift(object);
  const guards = findParts(object, "guard");
  if (kind === "custom") {
    const all = new THREE.Box3().setFromObject(model);
    const forks = rig.forks.length ? boxOf(rig.forks, model) : null;
    const ax = forks ? forks.max.x : (all.min.x + all.max.x) / 2;
    object.position.set(-ax, -all.min.y, -(all.min.z + all.max.z) / 2);
    model.updateMatrixWorld(true);
  }
  const box = new THREE.Box3().setFromObject(model);
  const length = box.max.x - box.min.x;
  const width = box.max.z - box.min.z;
  let cargo: Body["cargo"];
  if (rig.forks.length) {
    const forks = boxOf(rig.forks, model);
    cargo = {
      x: kind === "forklift" ? -PALLET_OFFSET : (forks.min.x + forks.max.x) / 2,
      y: kind === "forklift" ? 0 : Math.max(0, forks.min.y),
      size: CARTON_SIZE,
      pallet: true,
    };
  } else if (kind === "m68") {
    cargo = { x: (box.min.x + box.max.x) / 2, y: M68_DECK_Y, size: M68_CARGO, pallet: false };
  } else {
    cargo = {
      x: (box.min.x + box.max.x) / 2,
      y: box.max.y,
      size: [Math.min(0.9, length * 0.8), 0.4, Math.min(0.9, width * 0.8)],
      pallet: false,
    };
  }
  const forkFlash = [...rig.forks, ...guards].flatMap(addFlashOverlays);
  const lod: Body["lod"] = [];
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) lod.push({ mesh, high: mesh.geometry });
  });
  return {
    object: model,
    rig: rig.forks.length ? rig : null,
    forkFlash,
    materials,
    box,
    cargo,
    lod,
    textures,
  };
};

/** 一台車; 模型載不到 (上傳的檔案壞了、網路斷了) 時外面的 ModelBoundary 可以改畫叉車 */
const Vehicle3D: FC<Props & { model: VehicleModel }> = ({ model, ...props }) => {
  const scene = useGLTF(model.url, false, true).scene;
  const { quality } = useStage();
  // 內建的車換成實車外觀; 上傳的模型照它自己的材質
  const template = useMemo(
    () => (model.kind === "custom" ? { scene, numberSlots: [] } : lookTemplate(scene, model.kind, quality)),
    [scene, model.kind, quality],
  );
  const number = props.id ? vehicleNumber(props.id) : null;
  const body = useMemo(
    () => buildBody(template.scene, model.kind, model.yaw, quality === "high", { slots: template.numberSlots, text: number }),
    [template, model.kind, model.yaw, quality, number],
  );
  useEffect(
    () => () => {
      body.materials.forEach((m) => m.dispose());
      body.textures.forEach((t) => t.dispose());
    },
    [body],
  );
  return <VehicleShell {...props} fitLength={model.fitLength} body={body} />;
};

export default Vehicle3D;

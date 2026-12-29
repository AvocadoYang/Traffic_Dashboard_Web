import { FC, MutableRefObject, ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ErrorBoundary } from "react-error-boundary";
import { Grid, MapControls } from "@react-three/drei";
import * as THREE from "three";
import styled from "styled-components";
import { useAtom, useAtomValue } from "jotai";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { renderQualityAtom, renderQualityPrefAtom, Stage, StageContext } from "./renderQuality";
import { StageHigh, StageLow, Vignette } from "./Stage3D";

/**
 * 3D 檢視的共用外框: 畫布、光線、像地圖一樣的操作 (左鍵平移、右鍵旋轉、滾輪往游標縮放),
 * 一開始對準整個範圍, 可以跟著某台車。
 *
 * 座標: three.js 的 y 朝上是高度, 地面是 xz 平面。ROS 座標 (公尺) 換過來是
 * 世界 x = ROS x、世界 z = -ROS y, 從上往下看時方向跟 2D 地圖一樣;
 * 車頭角度 (ROS 逆時針為正) 直接當繞 y 軸的旋轉。
 *
 * 只在有東西變的時候才畫 (frameloop="demand"): 中控室的電腦整天開著, 沒車在動時不用一秒畫 60 次。
 * 會動的東西自己要求下一幀: 車還在走、牙叉還在升降就 invalidate, 新的即時資料進來時 (CameraApi.invalidate)、
 * 回放時間變了也是; 一直閃的告警用 useBlinkFrames, 一秒 15 幀就夠。
 *
 * 畫質 (renderQuality.ts) 照使用者的選擇: 精緻 / 流暢的燈光、背景、陰影、倒影在 Stage3D, 車和設備的材質各自看
 * StageContext。畫面一律由這裡的 Renderer 畫 (priority 1 的 useFrame), 要在每幀畫完之後讀畫布的 (錄影)
 * 用 priority 2 的 useFrame。
 */

/**
 * 要載模型的東西 (車、設備) 包這個: 載入中先不畫; 載入失敗 (網路斷、檔案不見) 只少畫這一個
 * (或改畫 fallback, 例如上傳的模型壞了改畫叉車), 不然錯誤會從畫布一路往外丟, 整個頁面都會白掉。
 * resetKeys 變了 (例如換了模型檔) 就再試一次
 */
export const ModelBoundary: FC<{ children: ReactNode; fallback?: ReactNode; resetKeys?: unknown[] }> = ({
  children,
  fallback = null,
  resetKeys,
}) => (
  <ErrorBoundary
    fallback={
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>{fallback}</Suspense>
      </ErrorBoundary>
    }
    resetKeys={resetKeys}
    onError={(e) => console.error("3D 模型載入失敗:", e)}
  >
    <Suspense fallback={null}>{children}</Suspense>
  </ErrorBoundary>
);

/** ROS 座標的範圍 (公尺) */
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export type CameraApi = {
  /** 回到看得到整個範圍的視角 */
  reset: () => void;
  /** 拉近 (factor > 1) 或拉遠 */
  zoom: (factor: number) => void;
  /** 螢幕上的位置 -> 地面上的 ROS 座標 */
  groundAt: (clientX: number, clientY: number) => { x: number; y: number } | null;
  /** 地面上的 ROS 座標 -> 螢幕上的位置 */
  toClient: (x: number, y: number) => { x: number; y: number } | null;
  /**
   * 鏡頭順順地移到某個地方 (ROS 座標); distance: 離那裡多遠 (本來就比較近就不拉遠;
   * fit: 照這個距離, 要拉遠也拉遠, 例如框住整個區域)
   */
  flyTo: (x: number, y: number, distance?: number, fit?: boolean) => void;
  /** 目前鏡頭: 看的地面位置 (ROS 座標) + 鏡頭相對那裡的位移 (three 座標) */
  getView: () => { tx: number; ty: number; dx: number; dy: number; dz: number } | null;
  /** 直接切到某個鏡頭 (getView 的格式) */
  setView: (v: { tx: number; ty: number; dx: number; dy: number; dz: number }) => void;
  /** 資料變了, 要求畫下一幀 (畫布外面的人用) */
  invalidate: () => void;
};

/** 一直閃的東西 (告警、設備訊號) 每隔多久要求畫一次 (ms): 一秒 15 幀, 閃 1.5 次夠順了 */
const BLINK_FRAME_MS = 66;

/** 閃爍用: 回傳的函式在 useFrame 裡呼叫, 過一下再畫下一幀 (同一段時間只排一次) */
export const useBlinkFrames = () => {
  const invalidate = useThree((s) => s.invalidate);
  const pending = useRef(0);
  useEffect(() => () => window.clearTimeout(pending.current), []);
  return useCallback(() => {
    if (pending.current) return;
    pending.current = window.setTimeout(() => {
      pending.current = 0;
      invalidate();
    }, BLINK_FRAME_MS);
  }, [invalidate]);
};

/** flyTo 飛多久 (ms) */
const FLY_MS = 700;

const Wrap = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  /* 標籤 (drei Html) 的 z-index 關在這裡面, 不要蓋過地圖外的工具列、對話框 */
  isolation: isolate;
  touch-action: none;
`;

/** 從正南方往下看的角度 (0 = 水平, 90 = 正上方) */
const VIEW_ELEVATION = (55 * Math.PI) / 180;
const FOV = 45;

const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** drei MapControls (three-stdlib) 用到的部分 */
type Controls = {
  enabled: boolean;
  target: THREE.Vector3;
  mouseButtons: { LEFT?: THREE.MOUSE; MIDDLE?: THREE.MOUSE; RIGHT?: THREE.MOUSE };
  minDistance: number;
  maxDistance: number;
  update: () => void;
};

/** 駕駛視角: 鏡頭在車後多遠、多高, 看車前多遠 (公尺) */
const DRIVE_BACK = 3.2;
const DRIVE_HEIGHT = 1.9;
const DRIVE_AHEAD = 5;
/** 駕駛視角轉向跟上車頭的快慢 (越大越快) */
const DRIVE_TURN_RATE = 5;

/** distance: 順便拉到離車這麼遠; 沒給就維持使用者自己縮放的遠近 */
export type FollowPose = { x: number; y: number; yaw?: number; distance?: number };

/** 自動鏡頭: 要看地面的哪裡、離多遠 */
export type FramePose = { x: number; y: number; distance: number };
/** 自動鏡頭移過去的快慢 (越大越快): 比跟車慢, 看得出畫面往哪裡移 */
const FRAME_RATE = 2.5;

const CameraRig: FC<{
  bounds: Bounds | null;
  fitMargin: number;
  follow: (() => FollowPose | null) | null;
  drive: boolean;
  frame: (() => FramePose | null) | null;
  apiRef?: MutableRefObject<CameraApi | null>;
}> = ({ bounds, fitMargin, follow, drive, frame, apiRef }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);

  /** 駕駛視角時就按了「看整張地圖」: 離開駕駛視角後要去整張地圖, 不是回到車子上方 */
  const homeAfterDrive = useRef(false);
  const driving = useRef(drive);
  driving.current = drive;
  const reset = useCallback(() => {
    if (!bounds || !controls) return;
    homeAfterDrive.current = driving.current;
    // 留一點邊 (車會開到點位外面一點); 斜著看時靠近鏡頭那一邊比較寬, 距離再拉遠一些才不會切到兩側
    const w = Math.max(bounds.maxX - bounds.minX, 1) + fitMargin;
    const h = Math.max(bounds.maxY - bounds.minY, 1) + fitMargin;
    const aspect = size.width / Math.max(size.height, 1);
    const span = Math.max(h, w / aspect);
    const distance = (span / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))) * 1.3;
    const target = new THREE.Vector3((bounds.minX + bounds.maxX) / 2, 0, -(bounds.minY + bounds.maxY) / 2);
    controls.target.copy(target);
    camera.position.set(target.x, distance * Math.sin(VIEW_ELEVATION), target.z + distance * Math.cos(VIEW_ELEVATION));
    controls.maxDistance = Math.max(distance * 4, 50);
    controls.update();
  }, [bounds, fitMargin, controls, camera, size.width, size.height]);

  // 範圍第一次拿到 (或換地圖) 時對準
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!bounds || !controls || !size.width) return;
    const key = `${bounds.minX},${bounds.minY},${bounds.maxX},${bounds.maxY}`;
    if (fittedFor.current === key) return;
    fittedFor.current = key;
    reset();
  }, [bounds, controls, size.width, reset]);

  // 跟車時左鍵改成繞著車轉 (平移會被拉回車上)
  useEffect(() => {
    if (!controls) return;
    controls.mouseButtons.LEFT = follow ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    controls.mouseButtons.RIGHT = follow ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  }, [controls, follow]);

  const flight = useRef<{ from: THREE.Vector3; to: THREE.Vector3; d0: number; d1: number; dir: THREE.Vector3; start: number } | null>(null);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!apiRef) return;
    const raycaster = new THREE.Raycaster();
    apiRef.current = {
      reset,
      zoom: (factor) => {
        if (!controls) return;
        const offset = camera.position.clone().sub(controls.target).divideScalar(factor);
        const length = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(offset.setLength(length));
        controls.update();
      },
      groundAt: (clientX, clientY) => {
        const rect = gl.domElement.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const hit = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
        return hit ? { x: hit.x, y: -hit.z } : null;
      },
      toClient: (x, y) => {
        const rect = gl.domElement.getBoundingClientRect();
        const p = new THREE.Vector3(x, 0, -y).project(camera);
        if (p.z > 1) return null;
        return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
      },
      flyTo: (x, y, distance, fit) => {
        if (!controls) return;
        const offset = camera.position.clone().sub(controls.target);
        const d0 = offset.length();
        flight.current = {
          from: controls.target.clone(),
          to: new THREE.Vector3(x, 0, -y),
          d0,
          d1: distance ? (fit ? THREE.MathUtils.clamp(distance, controls.minDistance, controls.maxDistance) : Math.min(d0, distance)) : d0,
          dir: offset.normalize(),
          start: performance.now(),
        };
        invalidate();
      },
      getView: () => {
        if (!controls) return null;
        const o = camera.position.clone().sub(controls.target);
        return { tx: controls.target.x, ty: -controls.target.z, dx: o.x, dy: o.y, dz: o.z };
      },
      setView: (v) => {
        if (!controls) return;
        flight.current = null;
        controls.target.set(v.tx, 0, -v.ty);
        camera.position.set(v.tx + v.dx, v.dy, -v.ty + v.dz);
        controls.update();
        invalidate();
      },
      invalidate,
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, reset, controls, camera, gl, invalidate]);

  const followed = useRef(new THREE.Vector3());
  /** 駕駛視角看的方向 (弧度, 順著車頭、慢慢轉過去) */
  const driveYaw = useRef<number | null>(null);

  // 離開駕駛視角: 回到從斜上方看著車 (不然鏡頭會留在車後低低的地方)
  const wasDriving = useRef(false);
  useEffect(() => {
    if (!controls) return;
    controls.enabled = !drive;
    if (drive) {
      wasDriving.current = true;
      driveYaw.current = null;
      flight.current = null;
    } else if (wasDriving.current) {
      wasDriving.current = false;
      if (homeAfterDrive.current) {
        reset();
        invalidate();
        return;
      }
      const p = follow?.();
      const target = p ? new THREE.Vector3(p.x, 0, -p.y) : controls.target.clone();
      controls.target.copy(target);
      camera.position.set(target.x, 14 * Math.sin(VIEW_ELEVATION), target.z + 14 * Math.cos(VIEW_ELEVATION));
      controls.update();
      invalidate();
    }
  }, [drive, controls, camera, follow, invalidate, reset]);

  /** 慢慢拉近 / 拉遠到離 target 這麼遠; 用倍率內插, 看起來速度一樣 */
  const easeDistance = (distance: number, dt: number) => {
    if (!controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const d = offset.length();
    const goal = THREE.MathUtils.clamp(distance, controls.minDistance, controls.maxDistance);
    if (Math.abs(goal / d - 1) < 0.002) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * FRAME_RATE);
    camera.position.copy(controls.target).add(offset.setLength(d * Math.pow(goal / d, k)));
    invalidate();
  };

  useFrame((_, dt) => {
    if (!controls) return;
    if (drive) {
      const p = follow?.();
      if (p) {
        const yaw = p.yaw ?? 0;
        if (driveYaw.current === null) driveYaw.current = yaw;
        let diff = yaw - driveYaw.current;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const k = 1 - Math.exp(-Math.min(dt, 0.1) * DRIVE_TURN_RATE);
        driveYaw.current += diff * k;
        // ROS 的 yaw 逆時針, three 的地面是 x / -y: 車頭方向 = (cos, 0, -sin)
        const dx = Math.cos(driveYaw.current);
        const dz = -Math.sin(driveYaw.current);
        camera.position.set(p.x - dx * DRIVE_BACK, DRIVE_HEIGHT, -p.y - dz * DRIVE_BACK);
        controls.target.set(p.x + dx * DRIVE_AHEAD, 0.4, -p.y + dz * DRIVE_AHEAD);
        camera.lookAt(controls.target);
        // 還在轉、車還在動, 下一幀接著畫
        invalidate();
      }
      return;
    }
    const f = flight.current;
    if (f) {
      // 慢慢停下來 (ease-out); 距離用倍率內插, 拉近拉遠看起來速度一樣
      const p = Math.min(1, (performance.now() - f.start) / FLY_MS);
      const e = 1 - Math.pow(1 - p, 3);
      controls.target.lerpVectors(f.from, f.to, e);
      camera.position.copy(controls.target).addScaledVector(f.dir, f.d0 * Math.pow(f.d1 / f.d0, e));
      controls.update();
      if (p < 1) invalidate();
      else flight.current = null;
    }
    const p = follow?.();
    if (p) {
      followed.current.set(p.x, 0, -p.y);
      const delta = followed.current.sub(controls.target).multiplyScalar(1 - Math.exp(-Math.min(dt, 0.1) * 8));
      controls.target.add(delta);
      camera.position.add(delta);
      if (p.distance) easeDistance(p.distance, dt);
      // 還沒追上就繼續畫
      if (delta.lengthSq() > 1e-8) invalidate();
    }
    const g = p ? null : frame?.();
    if (g) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * FRAME_RATE);
      const dx = (g.x - controls.target.x) * k;
      const dz = (-g.y - controls.target.z) * k;
      controls.target.x += dx;
      controls.target.z += dz;
      camera.position.x += dx;
      camera.position.z += dz;
      easeDistance(g.distance, dt);
      if (Math.hypot(dx, dz) > 1e-3) invalidate();
    }
    // 近平面跟著距離調: 拉很遠時地面上的路線、點位才不會跟底圖搶深度而閃爍
    const distance = camera.position.distanceTo(controls.target);
    const near = THREE.MathUtils.clamp(distance * 0.01, 0.05, 5);
    if (Math.abs(near - camera.near) / camera.near > 0.05) {
      camera.near = near;
      camera.far = Math.max(2000, distance * 20);
      camera.updateProjectionMatrix();
    }
  });

  return null;
};

type Props = {
  bounds: Bounds | null;
  /** 看整張地圖時要看到哪裡 (底圖常比車子會去的地方大很多, 對準底圖車子會縮在一角); 沒給就是 bounds */
  home?: Bounds | null;
  /** 對準範圍時四周留多少 (公尺): 地圖留 4 公尺 (車會開到點位外面一點), 設定頁的模型預覽留一點點 */
  fitMargin?: number;
  /** 背景色 (畫布外、底圖外的地方) */
  background: string;
  /** 地面格線的顏色 */
  gridColor: string;
  dark: boolean;
  follow?: (() => FollowPose | null) | null;
  /** 駕駛視角: 鏡頭在 follow 的車後面、順著車頭看 (要有 follow) */
  drive?: boolean;
  /** 自動鏡頭: 慢慢移到看得到這個範圍的地方 (沒有 follow 才算; 左鍵照樣是平移) */
  frame?: (() => FramePose | null) | null;
  /** 解析度最多幾倍 (錄影要比螢幕清楚時才給); 一樣是跑得順才升上去 */
  maxDpr?: number;
  apiRef?: MutableRefObject<CameraApi | null>;
  /** 點了空白處 (沒拖曳) */
  onPointerMissed?: () => void;
  children: ReactNode;
};

/** 解析度 (乘上螢幕倍率) 最多幾倍; 慢的電腦會自動降到 1 倍 (AdaptiveResolution) */
const MAX_DPR = 1.75;
/** 連續在畫的時候, 平均一幀比這個慢就降解析度、比 RAISE_MS 快才升回去 (ms) */
const LOWER_MS = 1000 / 24;
const RAISE_MS = 1000 / 50;
/** 量幾幀算一次平均; 兩幀之間超過 IDLE_MS 是沒在動 (只在有東西變的時候畫), 不算 */
const SAMPLE_FRAMES = 45;
const IDLE_MS = 150;
/** 精緻模式降到 1 倍解析度後平均一幀還比這個慢 (一秒不到 18 幀), 算畫不動 */
const SLOW_MS = 1000 / 18;

/**
 * 慢的電腦自動降解析度: 只看「連續在畫」的時候 (車在走、鏡頭在飛) 兩幀之間隔多久。
 * 不用 drei 的 PerformanceMonitor: 它算每秒幾幀, 這裡平常沒東西動就不畫, 會被誤判成很慢
 */
const AdaptiveResolution: FC<{ dpr: number; max: number; onChange: (dpr: number) => void; onSlow?: () => void }> = ({
  dpr,
  max,
  onChange,
  onSlow,
}) => {
  const s = useRef({ last: 0, sum: 0, n: 0, slow: 0 });
  useFrame(() => {
    const now = performance.now();
    const gap = now - s.current.last;
    s.current.last = now;
    if (gap > IDLE_MS) return;
    s.current.sum += gap;
    if (++s.current.n < SAMPLE_FRAMES) return;
    const avg = s.current.sum / s.current.n;
    s.current.sum = 0;
    s.current.n = 0;
    // 已經降到 1 倍還是很慢, 連續兩次才算 (剛切過來時要編譯 shader、上傳貼圖, 第一次量的會特別慢)
    s.current.slow = avg > SLOW_MS && dpr <= 1 ? s.current.slow + 1 : 0;
    if (s.current.slow >= 2 && onSlow) {
      s.current.slow = 0;
      onSlow();
    }
    if (avg > LOWER_MS && dpr > 1) onChange(Math.max(1, dpr - 0.5));
    else if (avg < RAISE_MS && dpr < max) onChange(Math.min(max, dpr + 0.25));
  });
  return null;
};

/**
 * 畫面由這裡畫 (priority 1 的 useFrame 讓 R3F 不自己畫): 精緻時陰影每幀只算一次 (地板倒影在這之前畫, 沿用上一幀的),
 * 畫完再疊暗角
 */
const Renderer: FC<{ stage: Stage }> = ({ stage }) => {
  const vignette = useMemo(() => (stage.quality === "high" ? new Vignette() : null), [stage.quality]);
  useEffect(() => () => vignette?.dispose(), [vignette]);
  useEffect(() => {
    vignette?.set(stage.dark ? 0.42 : 0.1, stage.dark ? "#000000" : "#1b2430");
  }, [vignette, stage.dark]);
  useFrame(({ gl, scene, camera }) => {
    if (gl.shadowMap.enabled) gl.shadowMap.needsUpdate = true;
    gl.render(scene, camera);
    vignette?.render(gl);
  }, 1);
  return null;
};

const Scene3D: FC<Props> = ({
  bounds,
  home,
  fitMargin = 4,
  background,
  gridColor,
  dark,
  follow = null,
  drive = false,
  frame = null,
  maxDpr,
  apiRef,
  onPointerMissed,
  children,
}) => {
  const max = Math.max(maxDpr ?? 1, Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1)));
  const [dpr, setDpr] = useState(max);
  useEffect(() => setDpr((v) => Math.min(v, max)), [max]);
  const quality = useAtomValue(renderQualityAtom);
  const stage = useMemo<Stage>(() => ({ quality, dark }), [quality, dark]);
  // 精緻畫不動 (降到最低解析度還是很慢): 沒自己選過畫質的 (自動) 改成流暢, 跟使用者說一聲; 自己選了精緻的照他的意思
  const [pref, setPref] = useAtom(renderQualityPrefAtom);
  const { t } = useTranslation();
  const [messageApi, messageHolder] = message.useMessage();
  const onSlow = useCallback(() => {
    if (pref !== "auto") return;
    setPref("low");
    void messageApi.info(t("fleet3d.quality.auto_low"), 6);
  }, [pref, setPref, t, messageApi]);
  return (
    <Wrap onContextMenu={(e) => e.preventDefault()}>
      {messageHolder}
      <Canvas
        frameloop="demand"
        dpr={dpr}
        camera={{ fov: FOV, near: 0.1, far: 2000, position: [0, 40, 40] }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          // 正式版不檢查 shader 編譯錯誤: 檢查要同步等編譯結果, 慢的電腦每編一次就卡一下
          gl.debug.checkShaderErrors = import.meta.env.DEV;
        }}
        // 量大小用 offsetWidth/Height (不受 CSS transform 影響): 放在對話框裡時, 打開的放大動畫中量到的會是縮小的,
        // 動畫結束版面大小沒變, ResizeObserver 不會再通知, 畫布就一直卡在錯的大小
        resize={{ offsetSize: true }}
        onPointerMissed={onPointerMissed}
      >
        <AdaptiveResolution dpr={dpr} max={max} onChange={setDpr} onSlow={quality === "high" ? onSlow : undefined} />
        <Renderer stage={stage} />
        {quality === "high" ? (
          <StageHigh background={background} dark={dark} bounds={bounds} />
        ) : (
          <StageLow background={background} dark={dark} />
        )}
        <MapControls makeDefault enableDamping dampingFactor={0.12} zoomToCursor minDistance={1.5} maxPolarAngle={Math.PI / 2 - 0.05} />
        <CameraRig bounds={home ?? bounds} fitMargin={fitMargin} follow={follow} drive={drive && !!follow} frame={frame} apiRef={apiRef} />
        <Grid
          position={[0, -0.02, 0]}
          infiniteGrid
          cellSize={1}
          sectionSize={10}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor={gridColor}
          sectionColor={gridColor}
          fadeDistance={bounds ? Math.max(200, (bounds.maxX - bounds.minX + bounds.maxY - bounds.minY) * 1.5) : 400}
          fadeStrength={1.5}
        />
        <StageContext.Provider value={stage}>
          <Suspense fallback={null}>{children}</Suspense>
        </StageContext.Provider>
      </Canvas>
    </Wrap>
  );
};

export default Scene3D;

import { FC, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FINALE_START, Segment, TIMELINE, TOTAL, segmentAt, smooth, window01 } from "./timeline";

type TimeRef = { current: number };

// ---------------- 天色 (依時間內插) ----------------
type Sky = { t: number; top: string; hor: string; bot: string; sun: string; cloud: string; sunY: number; stars: number; light: number };
// t 是整段影片的比例 (0 = 開頭, 1 = 結尾合照開始), 照片張數改變也一樣是 黎明 → 白天 → 黃昏 → 夜 → 天亮
const SKY_FRAC: Sky[] = [
  { t: 0, top: "#1b2350", hor: "#f2a47c", bot: "#6a6488", sun: "#ffb070", cloud: "#f6c9b2", sunY: 0.03, stars: 0.35, light: 0.8 },
  { t: 0.16, top: "#3b76c2", hor: "#cfe2f1", bot: "#9db5cb", sun: "#fff3da", cloud: "#ffffff", sunY: 0.45, stars: 0, light: 1.2 },
  { t: 0.42, top: "#3b76c2", hor: "#d6e4ee", bot: "#9db5cb", sun: "#fff3da", cloud: "#fdfcfa", sunY: 0.4, stars: 0, light: 1.2 },
  { t: 0.6, top: "#2d2a5e", hor: "#f2894a", bot: "#7a4f66", sun: "#ff8a3c", cloud: "#f6b08a", sunY: 0.05, stars: 0, light: 0.95 },
  { t: 0.74, top: "#1b1c46", hor: "#7c5a8c", bot: "#3c3256", sun: "#c97a7a", cloud: "#9a86a8", sunY: -0.02, stars: 0.3, light: 0.6 },
  { t: 0.82, top: "#050918", hor: "#1b2a55", bot: "#0a1130", sun: "#3a5299", cloud: "#38466f", sunY: -0.15, stars: 1, light: 0.35 },
  { t: 0.94, top: "#050918", hor: "#1b2a55", bot: "#0a1130", sun: "#3a5299", cloud: "#38466f", sunY: -0.15, stars: 1, light: 0.35 },
  { t: 1.08, top: "#3f538f", hor: "#ffcf98", bot: "#8a7e98", sun: "#ffc078", cloud: "#ffe1c6", sunY: 0.07, stars: 0.1, light: 0.95 },
];
const SKY: Sky[] = SKY_FRAC.map((k) => ({ ...k, t: k.t * FINALE_START }));
const SKY_C = SKY.map((k) => ({ ...k, c: { top: new THREE.Color(k.top), hor: new THREE.Color(k.hor), bot: new THREE.Color(k.bot), sun: new THREE.Color(k.sun), cloud: new THREE.Color(k.cloud) } }));
type SkyNow = { top: THREE.Color; hor: THREE.Color; bot: THREE.Color; sun: THREE.Color; cloud: THREE.Color; sunY: number; stars: number; light: number };
const skyNow: SkyNow = { top: new THREE.Color(), hor: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), cloud: new THREE.Color(), sunY: 0, stars: 0, light: 1 };
const sampleSky = (t: number): SkyNow => {
  let i = SKY_C.length - 2;
  for (let k = 0; k < SKY_C.length - 1; k++) if (t < SKY_C[k + 1].t) { i = k; break; }
  const a = SKY_C[i], b = SKY_C[i + 1];
  const f = smooth((t - a.t) / (b.t - a.t));
  for (const key of ["top", "hor", "bot", "sun", "cloud"] as const) skyNow[key].copy(a.c[key]).lerp(b.c[key], f);
  skyNow.sunY = a.sunY + (b.sunY - a.sunY) * f;
  skyNow.stars = a.stars + (b.stars - a.stars) * f;
  skyNow.light = a.light + (b.light - a.light) * f;
  return skyNow;
};

// ---------------- 貼圖 (畫布生成, 不需要任何素材檔) ----------------
const makeCloudTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 14; i++) {
    const x = 128 + (Math.random() - 0.5) * 120;
    const y = 128 + (Math.random() - 0.5) * 60;
    const r = 40 + Math.random() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const makeShadowTexture = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.filter = "blur(10px)";
  g.fillStyle = "#000";
  g.fillRect(22, 22, 84, 84);
  return new THREE.CanvasTexture(c);
};

// ---------------- 天空 ----------------
const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const skyFrag = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uBot; uniform vec3 uSun; uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHor, uBot, pow(clamp(-h, 0.0, 1.0), 0.35));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  c += uSun * (pow(s, 400.0) * 2.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.12);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const SkyDome: FC<{ timeRef: TimeRef }> = ({ timeRef }) => {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({ uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0.25, 0.1, -1) } }),
    [],
  );
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  useFrame(({ camera }) => {
    const s = sampleSky(timeRef.current);
    uniforms.uTop.value.copy(s.top);
    uniforms.uHor.value.copy(s.hor);
    uniforms.uBot.value.copy(s.bot);
    uniforms.uSun.value.copy(s.sun);
    uniforms.uSunDir.value.set(0.25, s.sunY, -1);
    mesh.current?.position.copy(camera.position);
    if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(s.hor);
    if (sun.current) {
      sun.current.color.copy(s.sun);
      sun.current.intensity = 2.4 * s.light;
      sun.current.position.set(25, Math.max(4, s.sunY * 60 + 8), -40);
    }
    if (hemi.current) {
      hemi.current.color.copy(s.top).lerp(s.hor, 0.5);
      hemi.current.groundColor.copy(s.bot);
      hemi.current.intensity = 2.0 * s.light + 0.6;
    }
  });
  return (
    <>
      <mesh ref={mesh} renderOrder={-10}>
        <sphereGeometry args={[500, 32, 16]} />
        <shaderMaterial vertexShader={skyVert} fragmentShader={skyFrag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <directionalLight ref={sun} position={[25, 20, -40]} />
      <hemisphereLight ref={hemi} />
    </>
  );
};

const Stars: FC<{ timeRef: TimeRef }> = ({ timeRef }) => {
  const pts = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const n = 900;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const y = 0.05 + Math.random() * 0.95;
      const r = Math.sqrt(1 - y * y);
      arr.set([Math.cos(th) * r * 300, y * 300, Math.sin(th) * r * 300], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);
  const mat = useRef<THREE.PointsMaterial>(null);
  useFrame(({ camera }) => {
    pts.current?.position.copy(camera.position);
    if (mat.current) mat.current.opacity = sampleSky(timeRef.current).stars;
  });
  return (
    <points ref={pts} geometry={geo} renderOrder={-9}>
      <pointsMaterial ref={mat} size={1.6} sizeAttenuation={false} color="#fff8e8" transparent opacity={0} depthWrite={false} fog={false} />
    </points>
  );
};

// ---------------- 雲海 ----------------
const Clouds: FC<{ timeRef: TimeRef }> = ({ timeRef }) => {
  const tex = useMemo(makeCloudTexture, []);
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85 }), [tex]);
  const group = useRef<THREE.Group>(null);
  const items = useMemo(
    () =>
      Array.from({ length: 260 }, () => ({
        x: (Math.random() - 0.5) * 260,
        y: -9 - Math.random() * 8,
        z: -230 + Math.random() * 260,
        s: 18 + Math.random() * 26,
      })),
    [],
  );
  useFrame((_, dt) => {
    mat.color.copy(sampleSky(timeRef.current).cloud);
    const g = group.current;
    if (!g) return;
    const step = 4 * Math.min(dt, 0.1);
    g.children.forEach((c) => {
      c.position.z += step;
      if (c.position.z > 30) c.position.z -= 260;
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <sprite key={i} material={mat} position={[it.x, it.y, it.z]} scale={[it.s, it.s * 0.45, 1]} />
      ))}
    </group>
  );
};

// ---------------- 照片 ----------------
const PHOTO_DIST = 6;

const Photo: FC<{ seg: Segment & { src: string }; idx: number; tex: THREE.Texture | null; timeRef: TimeRef; shadowTex: THREE.Texture }> = ({ seg, idx, tex, timeRef, shadowTex }) => {
  const group = useRef<THREE.Group>(null);
  const photoMat = useRef<THREE.MeshBasicMaterial>(null);
  const frameMat = useRef<THREE.MeshBasicMaterial>(null);
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null);
  const { camera, size } = useThree();
  const finale = seg.kind === "finale";
  const aspect = tex ? (tex.image as { width: number; height: number }).width / (tex.image as { width: number; height: number }).height : 4 / 3;
  const sign = idx % 2 === 0 ? 1 : -1;

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = timeRef.current;
    const op = finale ? window01(t, seg.start + 0.5, seg.end - 2.5, 2.2) : window01(t, seg.start - 0.5, seg.end + 0.5, 1.2);
    g.visible = op > 0.001 && !!tex;
    if (!g.visible) return;
    const p = (t - seg.start) / (seg.end - seg.start);
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * PHOTO_DIST * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const viewW = visH * (size.width / size.height);
    // 右側 30% 給名單; finale 置中
    const availW = finale ? viewW : viewW * 0.7;
    const cx = finale ? 0 : -viewW / 2 + availW / 2;
    const maxW = availW * (finale ? 0.62 : 0.8);
    const maxH = visH * (finale ? 0.56 : 0.66);
    let w = maxW, h = maxW / aspect;
    if (h > maxH) { h = maxH; w = h * aspect; }
    const sc = 1 + p * 0.05;
    g.position.set(cx + sign * (0.15 - p * 0.3) * (finale ? 0 : 1), (finale ? visH * 0.08 : visH * 0.02) + Math.sin(p * Math.PI) * 0.04, -PHOTO_DIST);
    g.rotation.set(0, finale ? 0 : sign * (0.12 - p * 0.08), finale ? 0 : sign * -0.012);
    g.scale.set(w * sc, h * sc, 1);
    if (photoMat.current) photoMat.current.opacity = op;
    if (frameMat.current) frameMat.current.opacity = op;
    if (shadowMat.current) shadowMat.current.opacity = op * 0.45;
  });

  if (!tex) return null;
  // 每個平面的單位大小 = 1, 外框以比例放大 (group 本身縮放到照片尺寸)
  return (
    <group ref={group} visible={false}>
      <mesh position={[0.03, -0.05, -0.03]} scale={[1.35, 1.4, 1]}>
        <planeGeometry />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} color="#000" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.01]} scale={[1.035, 1.045, 1]}>
        <planeGeometry />
        <meshBasicMaterial ref={frameMat} color="#f6efe2" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh>
        <planeGeometry />
        <meshBasicMaterial ref={photoMat} map={tex} color="#fff3e4" transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
};

// ---------------- 攝影機 ----------------
const CameraRig: FC<{ timeRef: TimeRef }> = ({ timeRef }) => {
  const { camera } = useThree();
  useFrame(() => {
    const t = timeRef.current;
    const seg = segmentAt(t);
    const p = Math.min(1, Math.max(0, (t - seg.start) / (seg.end - seg.start)));
    // 開場: 從往下看雲海慢慢抬頭到地平線
    const tilt = seg.kind === "opening" ? THREE.MathUtils.lerp(-7, 0, smooth(p * 1.1)) : 0;
    camera.position.set(Math.sin(t * 0.05) * 0.12, 0.2 + Math.sin(t * 0.13) * 0.05, 0);
    camera.lookAt(camera.position.x * 0.5, tilt, -10);
  });
  return null;
};

// ---------------- 總場景 ----------------
export const CreditsScene: FC<{
  timeRef: TimeRef;
  pausedRef: { current: boolean };
  textures: Map<string, THREE.Texture | null>;
  onTick: (t: number) => void;
  onEnd: () => void;
}> = ({ timeRef, pausedRef, textures, onTick, onEnd }) => {
  const shadowTex = useMemo(makeShadowTexture, []);
  const ended = useRef(false);
  // 第一個訂閱 useFrame, 每格先推進時間, 其他元件都讀 timeRef
  useFrame((_, dt) => {
    if (!pausedRef.current) timeRef.current = Math.min(TOTAL, timeRef.current + Math.min(dt, 0.1));
    if (timeRef.current >= TOTAL && !ended.current) {
      ended.current = true;
      onEnd();
    }
    if (timeRef.current < TOTAL) ended.current = false;
    onTick(timeRef.current);
  });
  const photos = TIMELINE.filter((s): s is Segment & { src: string } => s.kind === "photo" || s.kind === "finale");
  return (
    <>
      <fog attach="fog" args={["#cfe2f1", 40, 230]} />
      <SkyDome timeRef={timeRef} />
      <Stars timeRef={timeRef} />
      <Clouds timeRef={timeRef} />
      {photos.map((s, i) => (
        <Photo key={s.src} seg={s} idx={i} tex={textures.get(s.src) ?? null} timeRef={timeRef} shadowTex={shadowTex} />
      ))}
      <CameraRig timeRef={timeRef} />
    </>
  );
};

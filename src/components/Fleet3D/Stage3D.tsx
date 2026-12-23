import { FC, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { REFLECT_LAYER } from "./renderQuality";

/**
 * 3D 場景的燈光與「攝影棚」(Scene3D 用), 照畫質分兩套:
 *
 * 流暢 (StageLow): 跟以前一樣, 一盞天光 + 兩盞平行光, 純色背景。
 *
 * 精緻 (StageHigh), 照登入頁影片的做法:
 *  - 環境反光: 用一個看不到的小場景 (深色: 暗倉庫 + 天花板長條燈 + 柔光箱; 淺色: 明亮攝影棚) 算成反射貼圖,
 *    烤漆、金屬上才有長條反光。
 *  - 主光投即時陰影, 陰影範圍跟著鏡頭看的地方 (地圖可能上百公尺, 一張陰影貼圖蓋不住整張), 對齊陰影貼圖的格子,
 *    平移時影子邊緣不會一直閃。
 *  - 深色時加紅色輪廓光、藍色補光 (同影片), 方向跟著鏡頭轉 (從哪個角度看都是逆光的輪廓)。
 *  - 地板倒影 (FloorMirror): 車、貨、設備從地板下鏡射畫一次 (低解析度, 自然有點糊), 淡淡地疊在地圖上。
 *  - 漸層背景、遠處淡進背景的霧、四周暗角 (Vignette)。
 * 地圖底圖、路線、點位都不受燈光影響 (MeshBasic), 顏色跟 2D 一樣。
 */

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

export const StageLow: FC<{ background: string; dark: boolean }> = ({ background, dark }) => (
  <>
    <color attach="background" args={[background]} />
    <hemisphereLight args={["#ffffff", dark ? "#3a4048" : "#b9c2cc", dark ? 0.9 : 1.2]} />
    <directionalLight position={[30, 60, 20]} intensity={dark ? 1.4 : 1.7} />
    <directionalLight position={[-40, 30, -30]} intensity={0.35} />
  </>
);

/** 主光從哪裡照過來 (從東南方的高處, 跟流暢的主光差不多) */
const KEY_DIR = new THREE.Vector3(25, 48, 30).normalize();
const SHADOW_SIZE = 2048;

/** 深色的反射環境: 暗的倉庫 + 天花板長條燈 + 兩側柔光箱 (同登入頁影片) */
const darkEnvScene = () => {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x05070a);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const panel = (c: THREE.Color, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    env.add(m);
  };
  for (const z of [-3.6, -1.2, 1.2, 3.6]) panel(new THREE.Color(6, 6.2, 6.8), 0, 6, z, 40, 0.15, 0.45);
  panel(new THREE.Color(1.2, 1.35, 1.7), 0, 2.4, -9, 18, 3.2, 0.2);
  panel(new THREE.Color(1.1, 1.2, 1.5), 0, 2.4, 9, 18, 3.2, 0.2);
  panel(new THREE.Color(1.7, 0.45, 0.32), -10, 1.6, 0, 0.2, 2.6, 12);
  panel(new THREE.Color(0.8, 0.9, 1.1), 10, 2, 0, 0.2, 2.2, 10);
  return env;
};

const disposeScene = (s: THREE.Scene) =>
  s.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
  });

/** 背景色換成漸層的兩端: 中間亮一點、四周暗一點 (淺色主題只差一點點) */
const gradientStops = (background: string, dark: boolean) => {
  const base = new THREE.Color(background);
  const hsl = base.getHSL({ h: 0, s: 0, l: 0 });
  const center = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1, hsl.l + (dark ? 0.05 : 0.03)));
  const edge = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, hsl.l * (dark ? 0.45 : 0.93)));
  return { center, edge };
};

const gradientTexture = (center: THREE.Color, edge: THREE.Color) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(128, 110, 0, 128, 128, 182);
  grad.addColorStop(0, `#${center.getHexString()}`);
  grad.addColorStop(1, `#${edge.getHexString()}`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** drei MapControls 的 target (鏡頭看的地方); 沒有控制器 (設定頁的預覽也有) 時看原點 */
const useControlsTarget = () => {
  const controls = useThree((s) => s.controls) as unknown as { target?: THREE.Vector3 } | null;
  const fallback = useMemo(() => new THREE.Vector3(), []);
  return () => controls?.target ?? fallback;
};

export const StageHigh: FC<{ background: string; dark: boolean; bounds: Bounds | null }> = ({ background, dark, bounds }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const targetOf = useControlsTarget();
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  // 陰影: 每幀只在主畫面算一次 (Scene3D 的 Renderer 在主畫面前把 needsUpdate 打開; 地板倒影那次沿用)
  useLayoutEffect(() => {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
    return () => {
      gl.shadowMap.enabled = false;
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl, invalidate]);

  // 反射環境
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = dark ? darkEnvScene() : new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    disposeScene(envScene);
    scene.environment = rt.texture;
    scene.environmentIntensity = dark ? 0.75 : 0.6;
    invalidate();
    return () => {
      if (scene.environment === rt.texture) scene.environment = null;
      rt.dispose();
    };
  }, [gl, scene, dark, invalidate]);

  // 漸層背景 + 霧
  const stops = useMemo(() => gradientStops(background, dark), [background, dark]);
  useLayoutEffect(() => {
    const tex = gradientTexture(stops.center, stops.edge);
    const fog = new THREE.Fog(stops.edge, 60, 300);
    scene.background = tex;
    scene.fog = fog;
    invalidate();
    return () => {
      if (scene.background === tex) scene.background = null;
      if (scene.fog === fog) scene.fog = null;
      tex.dispose();
    };
  }, [scene, stops, invalidate]);

  // 光也要照到地板倒影 (倒影的鏡頭只看 REFLECT_LAYER, 不在那層的光不算)
  useEffect(() => {
    for (const l of [keyRef.current, rimRef.current, fillRef.current, hemiRef.current]) l?.layers.enableAll();
  }, []);

  const snapped = useMemo(() => new THREE.Vector3(), []);
  const basis = useMemo(() => {
    const z = KEY_DIR.clone();
    const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
    const y = z.clone().cross(x);
    return { x, y, z };
  }, []);
  const last = useRef({ half: 0 });
  const camDir = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const key = keyRef.current;
    const target = targetOf();
    const distance = camera.position.distanceTo(target);
    if (key) {
      // 陰影範圍: 看越遠範圍越大 (一格一格跳, 不要每幀都變), 拉遠看整張地圖時影子粗一點沒關係
      const half = Math.pow(1.25, Math.ceil(Math.log(THREE.MathUtils.clamp(distance * 0.75, 8, 120)) / Math.log(1.25)));
      const shadowCam = key.shadow.camera;
      if (half !== last.current.half) {
        last.current.half = half;
        shadowCam.left = -half;
        shadowCam.right = half;
        shadowCam.top = half;
        shadowCam.bottom = -half;
        shadowCam.near = 1;
        shadowCam.far = 400;
        shadowCam.updateProjectionMatrix();
        // 陰影的偏移跟著一格多大調, 拉遠時才不會整片自己遮自己 (shadow acne)
        key.shadow.normalBias = ((2 * half) / SHADOW_SIZE) * 1.5;
      }
      // 對齊陰影貼圖的格子: 平移時影子不會一直閃
      const texel = (2 * half) / SHADOW_SIZE;
      const lx = Math.round(target.dot(basis.x) / texel) * texel;
      const ly = Math.round(target.dot(basis.y) / texel) * texel;
      const lz = target.dot(basis.z);
      snapped.set(0, 0, 0).addScaledVector(basis.x, lx).addScaledVector(basis.y, ly).addScaledVector(basis.z, lz);
      key.target.position.copy(snapped);
      key.target.updateMatrixWorld();
      key.position.copy(snapped).addScaledVector(KEY_DIR, 150);
    }
    // 輪廓光從鏡頭的對面 (逆光)、補光從鏡頭的側面, 從哪個方向看都一樣好看。
    // 都壓得很低 (掠過側面): 高了會把頂面整片染色 (MiR 的金屬頂板會變粉紅)
    camDir.subVectors(camera.position, target).setY(0);
    const az = camDir.lengthSq() > 1e-6 ? Math.atan2(camDir.x, camDir.z) : 0;
    rimRef.current?.position.set(-Math.sin(az) * 30, 6, -Math.cos(az) * 30);
    fillRef.current?.position.set(Math.sin(az + 1.9) * 30, 8, Math.cos(az + 1.9) * 30);
    // 霧: 看的地方清楚, 遠過鏡頭距離好幾倍的地方才淡進背景
    const fog = scene.fog as THREE.Fog | null;
    if (fog?.isFog) {
      fog.near = Math.max(distance * 1.6, 40);
      fog.far = Math.max(distance * 5, 160);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemiRef} args={dark ? [0x8fa6c8, 0x0a0c10, 0.55] : [0xffffff, 0xc9ced6, 0.85]} />
      <directionalLight
        ref={keyRef}
        color={dark ? 0xdfe9ff : 0xfff6ea}
        intensity={dark ? 2.1 : 2.3}
        castShadow
        shadow-mapSize={[SHADOW_SIZE, SHADOW_SIZE]}
        shadow-bias={-0.0004}
        shadow-radius={3}
      />
      <directionalLight ref={rimRef} color={dark ? 0xff5a3c : 0xffffff} intensity={dark ? 1.3 : 0.5} />
      <directionalLight ref={fillRef} color={dark ? 0x4f8cff : 0xdfe9ff} intensity={dark ? 1.0 : 0.35} />
      {bounds && <ShadowCatcher bounds={bounds} opacity={dark ? 0.62 : 0.3} />}
      {bounds && <FloorMirror bounds={bounds} strength={dark ? 0.45 : 0.3} falloff={dark ? 1 : 0.7} />}
    </>
  );
};

/** 地圖外面多鋪多少 (公尺): 車會開到底圖外一點, 影子、倒影不要切一半 */
const FLOOR_MARGIN = 6;
const floorRect = (b: Bounds) => {
  const w = b.maxX - b.minX + FLOOR_MARGIN * 2;
  const h = b.maxY - b.minY + FLOOR_MARGIN * 2;
  return { w, h, cx: (b.minX + b.maxX) / 2, cz: -(b.minY + b.maxY) / 2 };
};

/** 地上只畫影子的一層 (底圖本身不受光, 顏色才跟 2D 一樣) */
const ShadowCatcher: FC<{ bounds: Bounds; opacity: number }> = ({ bounds, opacity }) => {
  const { w, h, cx, cz } = floorRect(bounds);
  return (
    <mesh position={[cx, 0.003, cz]} rotation-x={-Math.PI / 2} receiveShadow renderOrder={0}>
      <planeGeometry args={[w, h]} />
      <shadowMaterial transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
};

/** 倒影用多少解析度 (畫布的幾倍): 低一點自然有點糊, 像打蠟的地板, 也省 */
const MIRROR_SCALE = 0.45;

/**
 * 地板倒影: 鏡頭對地板 (y = 0) 鏡射, 只畫 REFLECT_LAYER (車、貨、設備) 到一張低解析度的貼圖,
 * 地上一片透明的面照投影座標讀那張貼圖, 淡淡地疊在地圖上。做法同 three 的 Reflector
 * (虛擬鏡頭是正常的旋轉, 不是鏡像, 三角形的正反面不會顛倒), 差在只畫一層、透明疊加。
 * 倒影離地越高越淡、越糊 (用倒影的深度算出那一點離地多高), 只有貼地的部分清楚, 像打蠟的地板,
 * 不會整台車、整排貨架都倒過來畫一次; 從正上方看也比斜看淡 (菲涅耳)。
 * 在 Renderer (priority 1) 畫主畫面之前畫 (priority 0.5), 車的位置那一幀已經更新過了
 */
const FloorMirror: FC<{ bounds: Bounds; strength: number; falloff: number }> = ({ bounds, strength, falloff }) => {
  const gl = useThree((s) => s.gl);
  const { w, h, cx, cz } = floorRect(bounds);
  const mirror = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      colorSpace: THREE.SRGBColorSpace,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
    rt.texture.generateMipmaps = false;
    const textureMatrix = new THREE.Matrix4();
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        tReflect: { value: rt.texture },
        tDepth: { value: rt.depthTexture },
        textureMatrix: { value: textureMatrix },
        strength: { value: strength },
        falloff: { value: falloff },
        near: { value: 0.1 },
        far: { value: 2000 },
        texel: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        varying vec3 vWorld;
        varying float vViewZ;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vec4 view = viewMatrix * world;
          vWorld = world.xyz;
          vViewZ = view.z;
          vUv = textureMatrix * world;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        #include <packing>
        uniform sampler2D tReflect;
        uniform sampler2D tDepth;
        uniform float strength;
        uniform float falloff;
        uniform float near;
        uniform float far;
        uniform vec2 texel;
        varying vec4 vUv;
        varying vec3 vWorld;
        varying float vViewZ;
        void main() {
          vec2 uv = vUv.xy / vUv.w;
          // 倒影那一點離地多高: 虛擬鏡頭在地板下 (y = -鏡頭高), 視線穿過地上這一點 (深度 vViewZ) 後打到東西,
          // 深度的比例就是沿視線走的比例
          float objZ = perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far);
          float lift = max(0.0, cameraPosition.y * (objZ / min(vViewZ, -1e-4) - 1.0));
          vec2 o = texel * min(lift * 5.0, 6.0);
          vec4 c = texture2D(tReflect, uv) * 0.4
            + texture2D(tReflect, uv + o) * 0.15
            + texture2D(tReflect, uv - o) * 0.15
            + texture2D(tReflect, uv + vec2(o.x, -o.y)) * 0.15
            + texture2D(tReflect, uv + vec2(-o.x, o.y)) * 0.15;
          float fresnel = mix(0.35, 1.0, pow(1.0 - clamp(normalize(cameraPosition - vWorld).y, 0.0, 1.0), 2.0));
          // 清掉的地方 rgb、alpha 都是 0, 糊開後除回 alpha 才不會邊緣發黑
          gl_FragColor = vec4(c.rgb / max(c.a, 1e-3), c.a * strength * fresnel * exp(-lift / falloff));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    material.toneMapped = true;
    return { rt, textureMatrix, material, camera: new THREE.PerspectiveCamera() };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    mirror.material.uniforms.strength.value = strength;
    mirror.material.uniforms.falloff.value = falloff;
  }, [mirror, strength, falloff]);
  useEffect(
    () => () => {
      mirror.rt.depthTexture?.dispose();
      mirror.rt.dispose();
      mirror.material.dispose();
    },
    [mirror],
  );

  const size = useMemo(() => new THREE.Vector2(), []);
  const tmp = useMemo(() => ({ look: new THREE.Vector3(), up: new THREE.Vector3(), clear: new THREE.Color() }), []);

  useFrame(({ scene, camera }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const v = mirror.camera;
    if (cam.position.y <= 0.02) return;
    gl.getDrawingBufferSize(size);
    const rw = Math.max(1, Math.round(size.x * MIRROR_SCALE));
    const rh = Math.max(1, Math.round(size.y * MIRROR_SCALE));
    if (mirror.rt.width !== rw || mirror.rt.height !== rh) mirror.rt.setSize(rw, rh);
    const u = mirror.material.uniforms;
    (u.texel.value as THREE.Vector2).set(1 / rw, 1 / rh);
    u.near.value = cam.near;
    u.far.value = cam.far;
    // 虛擬鏡頭: 位置、看的方向、上方都對地板鏡射
    cam.updateMatrixWorld();
    v.position.set(cam.position.x, -cam.position.y, cam.position.z);
    tmp.look.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position);
    tmp.look.y = -tmp.look.y;
    tmp.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    tmp.up.y = -tmp.up.y;
    v.up.copy(tmp.up);
    v.lookAt(tmp.look);
    v.near = cam.near;
    v.far = cam.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(cam.projectionMatrix);
    v.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    v.layers.set(REFLECT_LAYER);
    mirror.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    mirror.textureMatrix.multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);

    const prevTarget = gl.getRenderTarget();
    const prevBackground = scene.background;
    const prevFog = scene.fog;
    const prevAlpha = gl.getClearAlpha();
    gl.getClearColor(tmp.clear);
    const prevShadow = gl.shadowMap.needsUpdate;
    scene.background = null;
    scene.fog = null;
    gl.shadowMap.needsUpdate = false;
    gl.setRenderTarget(mirror.rt);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(scene, v);
    gl.setRenderTarget(prevTarget);
    gl.setClearColor(tmp.clear, prevAlpha);
    gl.shadowMap.needsUpdate = prevShadow;
    scene.background = prevBackground;
    scene.fog = prevFog;
  }, 0.5);

  return (
    <mesh position={[cx, 0.002, cz]} rotation-x={-Math.PI / 2} material={mirror.material} renderOrder={-0.5}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
};

/**
 * 四周暗角 (精緻): 主畫面畫完後疊一層全螢幕的漸層 (Scene3D 的 Renderer 呼叫 render)。
 * 不用 CSS 疊: 會蓋到車上的標籤 (drei Html 跟畫布在同一層)
 */
export class Vignette {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { strength: { value: 0.4 }, tint: { value: new THREE.Color(0, 0, 0) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float strength;
      uniform vec3 tint;
      varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * vec2(1.0, 0.86);
        float v = smoothstep(0.28, 0.78, length(d));
        gl_FragColor = vec4(tint, v * strength);
      }`,
  });

  constructor() {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  set(strength: number, tint: THREE.ColorRepresentation) {
    this.material.uniforms.strength.value = strength;
    (this.material.uniforms.tint.value as THREE.Color).set(tint);
  }

  render(gl: THREE.WebGLRenderer) {
    const auto = gl.autoClear;
    gl.autoClear = false;
    gl.render(this.scene, this.camera);
    gl.autoClear = auto;
  }

  dispose() {
    this.material.dispose();
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}

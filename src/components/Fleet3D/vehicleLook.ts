import * as THREE from "three";
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";

/**
 * 車的擬真外觀: 跟登入頁影片 (scripts/login-hero) 同一套, 依實車照片 (KENMEC 叉車、SW15 滾筒車) 與 MiR250 官方產品圖。
 *
 * 內建模型 (scripts/vehicle-models 產生) 只有頂點色 (CAD 零件色, 多半是隨便給的白灰色)、沒有法線。
 * 這裡照頂點色把每個三角形對到一種材質 (LOOK_RULES), 再把材質參數「烤」進頂點:
 * 顏色換成實車的顏色、粗糙度 / 金屬度 / 清漆 / 發光放進 look、glow 兩個屬性, 法線轉角 36 度以內抹平
 * (曲面外殼才有烤漆的連續反光)。這樣一個網格還是一個材質、一次畫完, 遠處的簡化版 (lowDetail) 也照用。
 *
 *  - 流暢 (low): MeshStandardMaterial 讀頂點的粗糙度、金屬度 (金屬度打折: 沒有環境反光時金屬會黑成一片), 燈會亮;
 *    成本跟以前一樣。
 *  - 精緻 (high): MeshPhysicalMaterial 多讀清漆層, 再加上車身印字 (KENMEC、車號、塔柱螢幕) 和 MiR 的藍色燈帶。
 *
 * 材質參數、LOOK_RULES 照登入頁影片的 scripts/login-hero/materials.ts 抄過來 (那份是錄影片用的, 沒有共用)。
 * 差別: MiR 頂板這裡改成霧面鋁 (App 多半從斜上方看, 全金屬會整片反射環境)。改顏色規則 (例如模型重新產生) 兩邊都要改。
 */

/** 一種材質: 顏色 (sRGB 色碼; 發光的是線性 RGB), 粗糙度、金屬度、清漆, glow = 發光強度 */
export type Look = {
  color: string | [number, number, number];
  roughness: number;
  metalness: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  glow?: number;
  envMapIntensity?: number;
};

const glow = (r: number, g: number, b: number, k: number): Look => ({ color: [r, g, b], roughness: 0.25, metalness: 0, glow: k });

export const LOOKS = {
  /** 叉車外殼: 亮面紅, 有清漆層 (照片上反光很強) */
  redGloss: { color: "#cf2a1f", roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.15 },
  /** SW15 鈑金烤漆: 比叉車深一點的紅 */
  redSteel: { color: "#b3161d", roughness: 0.36, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.08 },
  /** 叉車側板、底盤、塔柱: 黑色烤漆 */
  black: { color: "#121316", roughness: 0.46, metalness: 0.2, clearcoat: 0.35, clearcoatRoughness: 0.3 },
  /** 門架、牙叉: 黑色鋼材 */
  blackSteel: { color: "#17181b", roughness: 0.4, metalness: 0.65 },
  glossBlack: { color: "#07080a", roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 },
  rubber: { color: "#0b0b0c", roughness: 0.9, metalness: 0 },
  /** PU 輪 (米黃) */
  pu: { color: "#d6c07a", roughness: 0.55, metalness: 0 },
  /** 滾筒: 不鏽鋼 (環境反光壓低, 不然燈條反射整排過曝) */
  roller: { color: "#b4b9be", roughness: 0.34, metalness: 1, envMapIntensity: 0.4 },
  /** 側擋: 鋁合金 */
  alu: { color: "#c4c8cd", roughness: 0.32, metalness: 1 },
  steel: { color: "#8f9399", roughness: 0.4, metalness: 0.9 },
  /** 充電板: 綠色塑膠 + 銅觸點 */
  plate: { color: "#2fae4e", roughness: 0.42, metalness: 0 },
  copper: { color: "#d38c58", roughness: 0.28, metalness: 1 },
  /** MiR250: RAL 7011 鐵灰外殼 (聚碳酸酯) + 陽極處理鋁頂板 */
  mirGray: { color: "#434b4d", roughness: 0.5, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.45 },
  // 登入影片是全金屬; App 裡多半從斜上方看, 全金屬的頂板整片反射環境 (深色主題的紅色柔光箱 → 粉紅), 改成霧面鋁板
  mirTop: { color: "#c2c6ca", roughness: 0.45, metalness: 0.55 },
  amber: glow(1, 0.5, 0.05, 3),
  green: glow(0.1, 1, 0.3, 2.5),
  white: glow(1, 1, 1, 1.4),
  ledBlue: glow(0.1, 0.55, 1, 2.6),
} satisfies Record<string, Look>;
export type LookKey = keyof typeof LOOKS;
export type LookKind = "forklift" | "m68" | "mir";

type Rules = { byMesh?: Record<string, LookKey>; byHex: Record<string, LookKey>; meshFallback?: Record<string, LookKey>; fallback: LookKey };
/** 顏色群 → 材質 (登入頁影片做的時候用 HERO.inspect 一群一群標出來對照照片得到的) */
export const LOOK_RULES: Record<LookKind, Rules> = {
  forklift: {
    byHex: {
      "#ff0000": "redGloss", "#f10000": "redGloss", "#f46c66": "redGloss", // 外殼
      "#ffff00": "pu", // 驅動輪 / 承載輪
      "#bdbdbd": "plate", "#f4fd00": "copper", // 側面充電板
      "#ffd500": "amber", "#ffe700": "amber", "#f4ffb9": "amber", "#00ff00": "green", "#00e7ff": "white", // 塔柱頂的燈
      "#00ffff": "rubber", // 車尾下緣防撞條
    },
    meshFallback: { fork_mesh: "blackSteel", mast_inner_mesh: "blackSteel", mast_middle_mesh: "blackSteel" },
    fallback: "black", // 照片上側板、底盤、塔柱、門架都是黑的
  },
  m68: {
    byMesh: { guard_mesh: "alu" }, // 兩條側擋整個是鋁
    byHex: {
      "#ec5e52": "redSteel", "#ffffff": "redSteel", "#666666": "redSteel", // 車身、兩端的櫃門 (模型裡是白的, 實車是紅的)、滾筒下的底板
      "#a0a6aa": "roller", "#fafafa": "roller",
      "#767676": "rubber", // 底部防撞條
      "#000000": "glossBlack",
      "#00ff00": "green", "#ffda3f": "amber", "#f0ba3f": "amber", "#fffe6c": "amber", // 側面按鈕燈
      "#ffd0cb": "black", "#f9e100": "black", "#66666c": "black", "#bcbcbc": "black", "#d8d8d8": "black",
      "#fbf1db": "black", "#ffff00": "black", "#00d48e": "black",
    },
    fallback: "steel", // 剩下的是螺絲、支架
  },
  mir: {
    byHex: {
      "#a0a6aa": "mirGray", // 上下兩層外殼
      "#fafafa": "mirTop", "#8e8e8e": "mirTop", // 頂板
      "#898989": "rubber", // 頂板四角護角、輪子
      "#ffffff": "white", // 四角信號燈
      "#000000": "glossBlack", "#3f3f3f": "rubber", "#523fec": "rubber", "#da0000": "black",
    },
    fallback: "mirGray",
  },
};

const tmpColor = new THREE.Color();
/** 某個頂點的顏色群 (CAD 零件色的 sRGB 色碼) */
export const vertexHex = (col: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, v: number) => {
  if (col) tmpColor.fromBufferAttribute(col as THREE.BufferAttribute, v);
  else tmpColor.setRGB(1, 1, 1);
  return "#" + tmpColor.convertLinearToSRGB().getHexString();
};

/** 網格名稱 + 頂點色 → 材質 */
export const lookKeyOf = (kind: LookKind, meshName: string, hex: string): LookKey => {
  const rules = LOOK_RULES[kind];
  return rules.byMesh?.[meshName] ?? rules.byHex[hex] ?? rules.meshFallback?.[meshName] ?? rules.fallback;
};

/** 材質的顏色 (線性 RGB) */
export const lookColor = (look: Look, out = new THREE.Color()) =>
  typeof look.color === "string" ? out.set(look.color) : out.setRGB(look.color[0], look.color[1], look.color[2]);

/** 轉角幾度以內的法線抹平 (同登入頁影片; 調大的話低面數外殼的反光會出現皺摺) */
export const CREASE = Math.PI / 5;

/**
 * 把材質烤進頂點: color (線性 RGB)、look (粗糙度, 金屬度, 清漆, 清漆粗糙度)、glow (發光強度),
 * 法線照轉角抹平, 最後把相同的頂點合併回有索引的幾何 (遠處簡化、記憶體都靠索引)
 */
export const bakeLookGeometry = (geometry: THREE.BufferGeometry, kind: LookKind, meshName: string) => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = flat.getAttribute("position");
  const col = flat.getAttribute("color") as THREE.BufferAttribute | undefined;
  const n = pos.count;
  const color = new Float32Array(n * 3);
  const look = new Float32Array(n * 4);
  const glowAttr = new Float32Array(n);
  const c = new THREE.Color();
  for (let t = 0; t < n / 3; t++) {
    const l: Look = LOOKS[lookKeyOf(kind, meshName, vertexHex(col, t * 3))];
    lookColor(l, c);
    for (let k = t * 3; k < t * 3 + 3; k++) {
      color.set([c.r, c.g, c.b], k * 3);
      look.set([l.roughness, l.metalness, l.clearcoat ?? 0, l.clearcoatRoughness ?? 0], k * 4);
      glowAttr[k] = l.glow ?? 0;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", pos);
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.setAttribute("look", new THREE.BufferAttribute(look, 4));
  g.setAttribute("glow", new THREE.BufferAttribute(glowAttr, 1));
  const baked = mergeVertices(toCreasedNormals(g, CREASE));
  baked.computeBoundingBox();
  baked.computeBoundingSphere();
  return baked;
};

export type LookVariant = "high" | "low";
/** 流暢沒有環境反光, 金屬面只靠燈光會黑成一片, 金屬度打折 */
const LOW_METAL = 0.35;
/** 流暢的黑色件也一樣 (沒有反光勾邊, 深色主題下整片跟背景糊在一起): 底色最暗只到深灰 (線性 0.045 ≈ #3b3b3b) */
const LOW_FLOOR = 0.045;

/**
 * 讓材質讀頂點裡的外觀 (bakeLookGeometry)。材質 clone 之後要再呼叫一次 (onBeforeCompile 不會跟著複製),
 * 所以記在 userData.look
 */
export const patchLookMaterial = <M extends THREE.MeshStandardMaterial>(m: M, variant: LookVariant): M => {
  m.vertexColors = true;
  m.userData.look = variant;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 look;\nattribute float glow;\nvarying vec4 vLook;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLook = look;\nvGlow = glow;");
    let frag = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vLook;\nvarying float vGlow;")
      // 發光的零件 (燈): 本身是深色, 顏色當發光
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          (variant === "low" ? `diffuseColor.rgb = max(diffuseColor.rgb, vec3(${LOW_FLOOR}));\n` : "") +
          "vec3 lookGlow = diffuseColor.rgb * vGlow;\nif (vGlow > 0.0) diffuseColor.rgb = vec3(0.003);",
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vLook.x;")
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\nmetalnessFactor = vLook.y * ${variant === "low" ? LOW_METAL.toFixed(2) : "1.0"};`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += lookGlow;");
    if (variant === "high") {
      frag = frag.replace(
        "#include <lights_physical_fragment>",
        THREE.ShaderChunk.lights_physical_fragment
          .replace("material.clearcoat = clearcoat;", "material.clearcoat = clearcoat * vLook.z;")
          .replace("material.clearcoatRoughness = clearcoatRoughness;", "material.clearcoatRoughness = vLook.w;"),
      );
    }
    shader.fragmentShader = frag;
  };
  m.customProgramCacheKey = () => `vehicle-look-${variant}`;
  return m;
};

/** 材質 clone 之後補上外觀 (見 patchLookMaterial) */
export const repatchLook = (m: THREE.Material) => {
  const variant = m.userData.look as LookVariant | undefined;
  if (variant && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) patchLookMaterial(m as THREE.MeshStandardMaterial, variant);
  return m;
};

// ---------------------------------------------------------------- 印字 (貼花) 與貼圖

/** 從 origin 往 dir 打一條射線, 打到 target 的地方貼一張貼花; 回傳的 mesh 座標跟 target 的根一樣 (根要在原點) */
export function stamp(target: THREE.Object3D, origin: THREE.Vector3, dir: THREE.Vector3, size: THREE.Vector3, material: THREE.Material) {
  target.updateMatrixWorld(true);
  const d = dir.clone().normalize();
  const hits = new THREE.Raycaster(origin, d).intersectObject(target, true);
  const hit = hits[0];
  if (!hit) throw new Error(`stamp: 沒打到 (${origin.toArray().join(",")} → ${d.toArray().join(",")})`);
  const helper = new THREE.Object3D();
  helper.position.copy(hit.point);
  helper.lookAt(hit.point.clone().sub(d)); // 貼花 +z = 射線反方向 (朝外), 文字正著讀
  const mesh = new THREE.Mesh(new DecalGeometry(hit.object as THREE.Mesh, hit.point, helper.rotation, size), material);
  mesh.renderOrder = 2;
  return { mesh, point: hit.point.clone() };
}

const canvas = (w: number, h: number) => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext("2d")!] as const;
};
const tex = (cv: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const SANS = '"Liberation Sans", Arial, Helvetica, sans-serif';
type Ctx2D = CanvasRenderingContext2D & { letterSpacing?: string };

/** 白色 KENMEC 字樣 (寬:高 = 5:1); scale: 貼圖解析度倍數 (影片 1, App 裡車很小用一半) */
export function kenmecTexture(color = "#ffffff", scale = 1) {
  const [cv, g] = canvas(1280 * scale, 256 * scale);
  g.scale(scale, scale);
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 196px ${SANS}`;
  (g as Ctx2D).letterSpacing = "10px";
  g.fillText("KENMEC", 640, 136);
  return tex(cv);
}

/** 車號: 粗體窄字, 下半部有三條橫向鏤空 (照片上的樣式); 寬:高 = 4:3 */
export function numberTexture(n: string, scale = 1) {
  const [cv, g] = canvas(512 * scale, 384 * scale);
  g.scale(scale, scale);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  // 三位數字擠一點
  g.font = `700 ${n.length > 2 ? 240 : 330}px "Liberation Sans Narrow", "Arial Narrow", ${SANS}`;
  g.fillText(n, 256, 205);
  g.globalCompositeOperation = "destination-out";
  for (const y of [0.6, 0.71, 0.82]) g.fillRect(0, 384 * y, 512, 384 * 0.04);
  return tex(cv);
}

/** 叉車塔柱上的觸控螢幕畫面 (寬:高 = 4:3) */
export function screenTexture(scale = 1) {
  const [cv, g] = canvas(512 * scale, 384 * scale);
  g.scale(scale, scale);
  g.fillStyle = "#0c1a2c";
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = "#1d6fbf";
  g.fillRect(0, 0, 512, 56);
  g.fillStyle = "#ffffff";
  g.font = `700 30px ${SANS}`;
  g.textBaseline = "middle";
  g.fillText("KENMEC AGV", 20, 29);
  g.fillStyle = "#38d36b";
  g.beginPath();
  g.arc(470, 28, 12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.85)";
  [100, 150, 200, 250].forEach((y, i) => g.fillRect(24, y, [300, 220, 260, 180][i], 18));
  g.fillStyle = "#1d6fbf";
  g.fillRect(24, 300, 220, 56);
  g.fillStyle = "#2c3e55";
  g.fillRect(268, 300, 220, 56);
  return tex(cv);
}

/** 紙箱的貼圖: 牛皮紙色, 側面印 KENMEC 廣運 (照片上展場的箱子); 頂面有封箱膠帶 */
export const KRAFT = "#c39a68";
export function cartonTextures(scale = 1, random: () => number = Math.random) {
  const [cv, g] = canvas(512 * scale, 400 * scale);
  g.scale(scale, scale);
  g.fillStyle = KRAFT;
  g.fillRect(0, 0, 512, 400);
  for (let i = 0; i < 2500; i++) {
    // 紙纖維的雜訊
    g.fillStyle = `rgba(${random() < 0.5 ? "90,60,30" : "255,240,210"},${random() * 0.06})`;
    g.fillRect(random() * 512, random() * 400, 1 + random() * 3, 1);
  }
  const t = g as Ctx2D;
  g.fillStyle = "#2a2522";
  g.textBaseline = "alphabetic";
  g.font = `700 64px ${SANS}`;
  t.letterSpacing = "3px";
  g.fillText("KENMEC", 48, 196);
  g.font = `700 50px "Noto Sans CJK TC", "Microsoft JhengHei", sans-serif`;
  t.letterSpacing = "0px";
  g.fillText("廣運", 352, 194);
  g.font = `400 20px ${SANS}`;
  t.letterSpacing = "4px";
  g.fillText("AUTOMATION TECHNOLOGY", 50, 236);
  const [cv2, g2] = canvas(256 * scale, 256 * scale);
  g2.scale(scale, scale);
  g2.fillStyle = KRAFT;
  g2.fillRect(0, 0, 256, 256);
  g2.fillStyle = "rgba(225,200,160,0.9)";
  g2.fillRect(104, 0, 48, 256); // 封箱膠帶
  return { side: tex(cv), top: tex(cv2) };
}

// ---------------------------------------------------------------- MiR250 的 LED 燈帶

const roundRect = (hx: number, hz: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hz);
  s.lineTo(hx - r, -hz);
  s.quadraticCurveTo(hx, -hz, hx, -hz + r);
  s.lineTo(hx, hz - r);
  s.quadraticCurveTo(hx, hz, hx - r, hz);
  s.lineTo(-hx + r, hz);
  s.quadraticCurveTo(-hx, hz, -hx, hz - r);
  s.lineTo(-hx, -hz + r);
  s.quadraticCurveTo(-hx, -hz, -hx + r, -hz);
  return s;
};

/**
 * 官方產品圖上下兩層外殼中間有一圈藍色 LED, 模型裡沒有這個零件: 從側面往內打射線找出縫 (打最深的高度),
 * 在縫裡補一圈發光條。回傳 mesh (座標跟 model 一樣) 和找到的位置 (檢查用)。
 */
export function lightBand(model: THREE.Object3D, material: THREE.Material) {
  model.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  const depth = (o: THREE.Vector3, d: THREE.Vector3) => {
    rc.set(o, d);
    return rc.intersectObject(model, true)[0]?.distance ?? Infinity;
  };
  // 外殼在 0.1 ~ 0.29 m; 縫 = 長邊、短邊都打得比外殼深 3 cm 以上的那一段高度
  const rows: { y: number; dz: number; dx: number }[] = [];
  for (let y = 0.1; y <= 0.29; y += 0.0025) {
    rows.push({
      y,
      dz: depth(new THREE.Vector3(0.25, y, 1), new THREE.Vector3(0, 0, -1)),
      dx: depth(new THREE.Vector3(1, y, 0.12), new THREE.Vector3(-1, 0, 0)),
    });
  }
  const shellZ = Math.min(...rows.map((r) => r.dz));
  const shellX = Math.min(...rows.map((r) => r.dx));
  const gap = rows.filter((r) => r.dz < 0.95 && r.dx < 0.95 && r.dz > shellZ + 0.03 && r.dx > shellX + 0.03);
  if (!gap.length) throw new Error("lightBand: 找不到上下外殼中間的縫");
  const y0 = Math.min(...gap.map((r) => r.y));
  const y1 = Math.max(...gap.map((r) => r.y));
  const hx = 1 - Math.max(...gap.map((r) => r.dx)) + 0.003;
  const hz = 1 - Math.max(...gap.map((r) => r.dz)) + 0.003;
  const t = 0.006;
  const shape = roundRect(hx, hz, 0.05);
  shape.holes.push(roundRect(hx - t, hz - t, 0.05 - t));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  return { mesh: new THREE.Mesh(geo, material), found: { y0: +y0.toFixed(3), y1: +y1.toFixed(3), hx: +hx.toFixed(3), hz: +hz.toFixed(3) } };
}

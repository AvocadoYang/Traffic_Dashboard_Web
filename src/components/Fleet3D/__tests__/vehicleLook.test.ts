import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { qualityForGpu } from "../renderQuality";
import { vehicleNumber } from "../lookTemplate";
import { bakeLookGeometry, LOOKS, lookColor, lookKeyOf, vertexHex } from "../vehicleLook";

describe("qualityForGpu (沒選過畫質時的預設)", () => {
  it("獨立顯示卡、Apple M 系列、Iris Xe、AMD 內顯給精緻", () => {
    for (const gpu of [
      "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "NVIDIA GeForce RTX 3060/PCIe/SSE2",
      "Apple M1",
      "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "ANGLE (Intel, Intel(R) Arc(TM) A370M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "AMD Radeon(TM) Graphics",
    ]) {
      expect(qualityForGpu(gpu), gpu).toBe("high");
    }
  });

  it("一般文書電腦的內顯、軟體算圖、虛擬機、讀不到名稱給流暢", () => {
    for (const gpu of [
      "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "Intel(R) HD Graphics 4600",
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
      "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "SVGA3D; build: RELEASE; LLVM; (VMware)",
      "",
    ]) {
      expect(qualityForGpu(gpu), gpu).toBe("low");
    }
  });

  it("CPU 只有兩核的也給流暢 (顯示卡再好, 主執行緒也忙不過來)", () => {
    expect(qualityForGpu("NVIDIA GeForce GTX 1050", 2)).toBe("low");
  });
});

describe("vehicleNumber (印在叉車側面的車號)", () => {
  it("取車名最後一段數字, 去掉前面的 0, 最多三位", () => {
    expect(vehicleNumber("KM-FL-15")).toBe("15");
    expect(vehicleNumber("#SW15-635")).toBe("635");
    expect(vehicleNumber("mi250-01")).toBe("1");
    expect(vehicleNumber("AGV-0007")).toBe("7");
    expect(vehicleNumber("AGV-000")).toBe("0");
    expect(vehicleNumber("car-123456")).toBe("456");
  });

  it("車名沒有數字就不印", () => {
    expect(vehicleNumber("FORKLIFT")).toBeNull();
  });
});

/**
 * 一個方塊, 每個頂點都塗同一個零件色。規則表的色碼是登入頁影片 (HERO.inspect) 標出來的, 換算跟 vertexHex 一樣:
 * 頂點色 convertLinearToSRGB 之後再 getHexString (色彩管理又轉一次 sRGB), 所以這裡反過來轉兩次線性
 */
const coloredBox = (hex: string) => {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const c = new THREE.Color(hex).convertSRGBToLinear();
  const col = new Float32Array(g.getAttribute("position").count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
};

describe("bakeLookGeometry (材質烤進頂點)", () => {
  it("零件色照規則換成材質: 顏色、粗糙度 / 金屬度 / 清漆、發光都寫進頂點", () => {
    const baked = bakeLookGeometry(coloredBox("#ff0000"), "forklift", "body_mesh");
    const look = LOOKS.redGloss;
    const color = lookColor(look);
    const col = baked.getAttribute("color");
    const lk = baked.getAttribute("look");
    const glow = baked.getAttribute("glow");
    for (let i = 0; i < col.count; i++) {
      expect(col.getX(i)).toBeCloseTo(color.r, 5);
      expect(col.getY(i)).toBeCloseTo(color.g, 5);
      expect(col.getZ(i)).toBeCloseTo(color.b, 5);
      expect(lk.getX(i)).toBeCloseTo(look.roughness, 5);
      expect(lk.getY(i)).toBeCloseTo(look.metalness, 5);
      expect(lk.getZ(i)).toBeCloseTo(look.clearcoat, 5);
      expect(lk.getW(i)).toBeCloseTo(look.clearcoatRoughness, 5);
      expect(glow.getX(i)).toBe(0);
    }
  });

  it("燈的零件寫發光強度", () => {
    const baked = bakeLookGeometry(coloredBox("#00ff00"), "forklift", "body_mesh");
    expect(baked.getAttribute("glow").getX(0)).toBe(LOOKS.green.glow);
  });

  it("合併回有索引的幾何 (遠處簡化要用), 直角的邊保持銳利 (6 面 × 4 個頂點)", () => {
    const baked = bakeLookGeometry(coloredBox("#ff0000"), "forklift", "body_mesh");
    expect(baked.index).not.toBeNull();
    expect(baked.index!.count).toBe(36);
    expect(baked.getAttribute("position").count).toBe(24);
    expect(baked.getAttribute("normal")).toBeDefined();
    expect(baked.boundingSphere).not.toBeNull();
  });

  it("平滑的曲面 (轉角比 CREASE 小) 頂點會合併、法線抹平", () => {
    const sphere = new THREE.SphereGeometry(1, 32, 16).toNonIndexed();
    sphere.deleteAttribute("normal");
    sphere.deleteAttribute("uv");
    const baked = bakeLookGeometry(sphere, "forklift", "body_mesh");
    // 32×16 的球: 不含兩極的縫, 頂點數接近 (32 + 1) × (16 + 1), 比沒合併的三角形頂點少很多
    expect(baked.getAttribute("position").count).toBeLessThan(sphere.getAttribute("position").count / 4);
  });

  it("沒對到的顏色用該車型的預設材質; 網格名稱有專屬規則的先用網格", () => {
    expect(lookKeyOf("forklift", "body_mesh", "#123456")).toBe("black");
    expect(lookKeyOf("forklift", "fork_mesh", "#123456")).toBe("blackSteel");
    expect(lookKeyOf("forklift", "fork_mesh", "#ff0000")).toBe("redGloss");
    expect(lookKeyOf("m68", "guard_mesh", "#ec5e52")).toBe("alu");
    expect(lookKeyOf("mir", "body_mesh", "#a0a6aa")).toBe("mirGray");
  });

  it("vertexHex 的色碼跟規則表對得上", () => {
    const g = coloredBox("#f46c66");
    expect(vertexHex(g.getAttribute("color") as THREE.BufferAttribute, 0)).toBe("#f46c66");
    expect(vertexHex(undefined, 0)).toBe("#ffffff");
  });
});

import { createContext, useContext } from "react";
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { gpuName } from "./webgl";

/**
 * 3D 畫質, 使用者在 3D 工具列選, 存 localStorage, 所有 3D 畫面 (首頁、回放、設定頁的模型預覽) 共用:
 *  - high (精緻): 跟登入頁影片一樣的擬真材質 (清漆烤漆、金屬)、環境反光、即時陰影、地板倒影、車身印字。
 *  - low (流暢): 跟以前一樣輕 (沒有陰影、反光、倒影), 給沒有獨立顯示卡的電腦; 車一樣是實車的配色 (不多花效能)。
 *
 * 沒選過 (auto) 照這台電腦的顯示卡決定 (autoQuality); 精緻畫不動時 Scene3D 會自動改成流暢並提示。
 */
export type RenderQuality = "high" | "low";
export type RenderQualityPref = RenderQuality | "auto";

export const renderQualityPrefAtom = atomWithStorage<RenderQualityPref>("fleet-3d-quality", "auto", undefined, { getOnInit: true });

/** 軟體算圖 (沒有顯示卡、遠端桌面)、虛擬機、沒裝驅動的顯示卡 */
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|vmware|virtualbox|virgl|parallels|mesa offscreen/i;
/** 畫精緻沒問題的顯示卡: 獨立顯示卡、Apple M 系列、Intel Iris Xe / Arc、AMD 的內顯 (Ryzen APU) */
const CAPABLE_GPU = /nvidia|geforce|quadro|rtx|radeon|\bamd\b|apple|iris|\barc\b/i;

/** 顯示卡名稱 -> 預設畫質; 認不出來的 (多半是一般文書電腦的內顯) 先給流暢 */
export const qualityForGpu = (gpu: string, cores = 8): RenderQuality =>
  !SOFTWARE_GPU.test(gpu) && CAPABLE_GPU.test(gpu) && cores > 2 ? "high" : "low";

let auto: RenderQuality | null = null;
export const autoQuality = (): RenderQuality => {
  if (!auto) auto = qualityForGpu(gpuName(), navigator.hardwareConcurrency || 8);
  return auto;
};

/** 現在用的畫質 (auto 已經換成這台電腦的預設) */
export const renderQualityAtom = atom<RenderQuality>((get) => {
  const pref = get(renderQualityPrefAtom);
  return pref === "high" || pref === "low" ? pref : autoQuality();
});

/**
 * 畫布裡的元件 (車、設備) 照這個換材質、決定要不要投影子; Scene3D 提供。
 * dark: 地板 / 背景是深色 (精緻的車號光圈在深色地板上改成發光)
 */
export type Stage = { quality: RenderQuality; dark: boolean };
export const StageContext = createContext<Stage>({ quality: "low", dark: false });
export const useStage = () => useContext(StageContext);

/** 精緻: 地板倒影裡要畫的東西 (車、貨、設備) 開這一層 (Stage3D 的 FloorMirror 只畫這層) */
export const REFLECT_LAYER = 2;

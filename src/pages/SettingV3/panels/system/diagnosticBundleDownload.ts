import { createElement } from "react";
import { message } from "antd";
import i18next from "i18next";
import client from "@/api/axiosClient";
import DiagnosticBundleProgress from "./DiagnosticBundleProgress";
import {
  BundleSelection,
  DB_CATEGORIES,
  LOG_CATEGORIES,
} from "./diagnosticOptions";

/**
 * 診斷包下載的狀態放在元件外面: 打包要一段時間, 使用者可能先切去別頁。
 * 這樣下載照常完成、提示在任何頁面都看得到, 切回來按鈕也還是製作中。
 * 重新整理頁面會中斷下載, 這裡的狀態也一起歸零。
 */
export type BundleProgress = {
  phase: "collecting" | "packing";
  percent: number;
};
export type BundleMode = "quick" | "custom";
type State = {
  busy: boolean;
  hours: number;
  mode: BundleMode;
  /** 自選模式的勾選; 切回快速下載也留著 */
  selection: BundleSelection;
  progress: BundleProgress | null;
};

let state: State = {
  busy: false,
  hours: 24,
  mode: "quick",
  selection: { logs: [...LOG_CATEGORIES], db: [...DB_CATEGORIES] },
  progress: null,
};
const listeners = new Set<() => void>();

const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getSnapshot = () => state;

export const setHours = (hours: number) => setState({ hours });
export const setMode = (mode: BundleMode) => setState({ mode });
export const setSelection = (selection: BundleSelection) =>
  setState({ selection });

/** 同一個 key: 完成 / 失敗會直接取代「準備中」那一則 */
const MESSAGE_KEY = "diagnostic-bundle";

const t = (key: string) => (i18next.t as (k: string) => string)(key);

/** 錯誤回應因為 responseType 是 blob 會變成 Blob, 要先讀出文字才看得到後端的訊息 */
const errorMessageOf = async (e: any): Promise<string | undefined> => {
  const data = e?.response?.data;
  try {
    if (data instanceof Blob) return JSON.parse(await data.text())?.message;
    return data?.message;
  } catch {
    return undefined;
  }
};

const showProgress = () => {
  void message.open({
    key: MESSAGE_KEY,
    type: "loading",
    content: createElement(DiagnosticBundleProgress, {
      progress: state.progress,
    }),
    duration: 0,
  });
};

const POLL_MS = 1000;

/** 下載期間每秒問一次打包進度; 回傳停止的函式, 停止後晚到的回應會丟掉 */
const pollProgress = (requestId: string) => {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const tick = async () => {
    try {
      const res = await client.get("api/setting/diagnostic-bundle/progress", {
        params: { id: requestId },
        timeout: 5000,
      });
      const progress: BundleProgress | null = res.data?.progress ?? null;
      if (!stopped && progress) {
        setState({ progress });
        showProgress();
      }
    } catch {
      // 查不到進度 (例如後端還是舊版) 不影響下載
    }
    if (!stopped) timer = setTimeout(tick, POLL_MS);
  };
  timer = setTimeout(tick, POLL_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
};

export const downloadDiagnosticBundle = async () => {
  if (state.busy) return;
  setState({ busy: true, progress: null });
  showProgress();
  // 不用 crypto.randomUUID: 用 http 開的網頁沒有它
  const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const stopPolling = pollProgress(requestId);
  try {
    const res = await client.post(
      "api/setting/diagnostic-bundle",
      {
        hours: state.hours,
        requestId,
        // 快速下載不帶 include, 後端就是全部收
        include: state.mode === "custom" ? state.selection : undefined,
      },
      // 打包大的 log 可能超過預設逾時
      { responseType: "blob", timeout: 0 },
    );
    // 要在顯示結果之前停掉, 晚到的進度回應才不會蓋掉結果
    stopPolling();
    const disposition: string = res.headers["content-disposition"] ?? "";
    // 非 ASCII 檔名在 filename*=UTF-8''..., 先讀它
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const name = encoded
      ? decodeURIComponent(encoded)
      : (/filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "diagnostic.zip");
    const url = URL.createObjectURL(res.data as Blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    void message.open({
      key: MESSAGE_KEY,
      type: "success",
      content: t("diagnostic_bundle.done"),
      duration: 3,
    });
  } catch (e) {
    stopPolling();
    const text = await errorMessageOf(e);
    void message.open({
      key: MESSAGE_KEY,
      type: "error",
      content: text || t("diagnostic_bundle.failed"),
      // 使用者可能正在看別的頁面, 失敗訊息留久一點
      duration: 8,
    });
  } finally {
    stopPolling();
    setState({ busy: false, progress: null });
  }
};

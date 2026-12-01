import { message } from "antd";
import i18next from "i18next";
import client from "@/api/axiosClient";

/**
 * 診斷包下載的狀態放在元件外面: 打包要一段時間, 使用者可能先切去別頁。
 * 這樣下載照常完成、提示在任何頁面都看得到, 切回來按鈕也還是製作中。
 * 重新整理頁面會中斷下載, 這裡的狀態也一起歸零。
 */
type State = { busy: boolean; hours: number };

let state: State = { busy: false, hours: 24 };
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

export const downloadDiagnosticBundle = async () => {
  if (state.busy) return;
  setState({ busy: true });
  void message.open({
    key: MESSAGE_KEY,
    type: "loading",
    content: t("diagnostic_bundle.preparing"),
    duration: 0,
  });
  try {
    const res = await client.post(
      "api/setting/diagnostic-bundle",
      { hours: state.hours },
      // 打包大的 log 可能超過預設逾時
      { responseType: "blob", timeout: 0 },
    );
    const disposition: string = res.headers["content-disposition"] ?? "";
    const name =
      /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? "diagnostic.zip";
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
    const text = await errorMessageOf(e);
    void message.open({
      key: MESSAGE_KEY,
      type: "error",
      content: text || t("diagnostic_bundle.failed"),
      // 使用者可能正在看別的頁面, 失敗訊息留久一點
      duration: 8,
    });
  } finally {
    setState({ busy: false });
  }
};

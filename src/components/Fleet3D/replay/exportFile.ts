import dayjs from "dayjs";
import client from "@/api/axiosClient";
import type { TrackRange } from "@/api/useTrackArchive";
import type { Video } from "./recorder";

/** 後端打包這段時間的摘要、表格和 log (zip) */
export const fetchReplayLogs = async (range: TrackRange, signal: AbortSignal): Promise<Blob> => {
  // log 多時打包要一段時間, 不設逾時
  const res = await client.post("api/amr/track-export", range, { responseType: "blob", timeout: 0, signal });
  const blob = res.data as Blob;
  // 後端沒有這支 API 時, 網址可能被轉去回一頁 HTML
  if (!blob.type.includes("zip")) throw new Error("unexpected track-export response");
  return blob;
};

/** 失敗時後端給的說明 (responseType 是 blob, 要先讀出文字); 後端還沒更新 (沒有這支 API) 是 "missing" */
export const exportErrorOf = async (e: unknown): Promise<string | "missing" | null> => {
  const res = (e as { response?: { status?: number; data?: unknown } })?.response;
  if (res?.status === 404 || (e as Error)?.message === "unexpected track-export response") return "missing";
  try {
    const data = res?.data instanceof Blob ? JSON.parse(await res.data.text()) : res?.data;
    return typeof data?.message === "string" ? data.message : null;
  } catch {
    return null;
  }
};

/** 影片放進後端打包好的 zip (已經壓好的檔案照搬, 影片本來就壓過, 直接放) */
export const addVideo = async (logs: Blob, video: Video): Promise<Blob> => {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(logs);
  // zip 裡的時間沒有時區, jszip 寫的是 UTC: 先換成當地時間, 解壓後檔案時間才對
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  zip.file(`影片.${video.ext}`, video.blob, { compression: "STORE", date });
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
};

export const exportName = ({ from, to }: TrackRange) => `fleet-replay-${dayjs(from).format("YYYYMMDD-HHmmss")}-${dayjs(to).format("HHmmss")}`;

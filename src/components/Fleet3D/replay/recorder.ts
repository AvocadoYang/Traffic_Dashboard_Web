import { evenSize, recordingMime } from "@/pages/SimulateV2/run/replayRecorder";
import { paintDom } from "./paintDom";

/**
 * 錄回放影片: 3D 畫面加上蓋在上面的標籤和資訊面板, 用瀏覽器內建的 MediaRecorder。
 * (WebCodecs 可以錄得比實際時間快, 但只有 https 能用, 現場是 http)
 * 照實際時間錄: 倍速 15 時, 15 分鐘的回放要錄 1 分鐘。
 */

const FPS = 30;
/** 每個像素每秒幾 bit: 720p 約 5 Mbps, 1080p 約 11 Mbps */
const BITS_PER_PIXEL = 0.18 * FPS;

export type Video = { blob: Blob; ext: "mp4" | "webm" };

export type VideoRecorder = {
  /** 3D 每畫完一幀呼叫: WebGL 畫布只有剛畫完那一刻讀得到 */
  frame: (gl: HTMLCanvasElement) => void;
  /** 分頁切到背景時畫面不會更新, 先停下來, 不然影片會停在同一個畫面很久 */
  pause: () => void;
  resume: () => void;
  stop: () => Promise<Video | null>;
};

export const canRecord = () => !!recordingMime() && typeof HTMLCanvasElement.prototype.captureStream === "function";

/** stage: 要錄的範圍 (3D 畫布和蓋在上面的東西); background: 3D 還沒畫好時的底色 */
export const createRecorder = (stage: HTMLElement, size: { width: number; height: number }, background: string): VideoRecorder | null => {
  const mime = recordingMime();
  const out = document.createElement("canvas");
  out.width = evenSize(size.width);
  out.height = evenSize(size.height);
  const ctx = out.getContext("2d", { alpha: false });
  if (!mime || !ctx || !canRecord()) return null;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, out.width, out.height);

  const stream = out.captureStream(FPS);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(out.width * out.height * BITS_PER_PIXEL) });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data);
  };
  const type = mime.split(";")[0];
  const stopped = new Promise<Video | null>((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(parts.length ? { blob: new Blob(parts, { type }), ext: type === "video/mp4" ? "mp4" : "webm" } : null);
    };
  });
  recorder.start(1000);

  let last = -Infinity;
  return {
    frame: (gl) => {
      // 螢幕更新比影片快, 多的不用畫
      const now = performance.now();
      if (now - last < 1000 / FPS - 5) return;
      last = now;
      ctx.drawImage(gl, 0, 0, out.width, out.height);
      paintDom(ctx, stage, out.width);
    },
    pause: () => recorder.state === "recording" && recorder.pause(),
    resume: () => recorder.state === "paused" && recorder.resume(),
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
      return stopped;
    },
  };
};

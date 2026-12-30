import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@/pages/SimulateV2/io/image";
import type { ExportJob } from "./exportJob";
import { addVideo, exportErrorOf, exportName, fetchReplayLogs } from "./exportFile";
import { Video, VideoRecorder, createRecorder } from "./recorder";
import type { ReplayClock } from "./useReplayClock";

/** 錄之前先等一下: 畫面換成影片的大小、自動鏡頭移到定位 */
const SETTLE_MS = 1200;
/** 播完再錄一下下, 最後一個畫面才不會一閃就沒了 */
const TAIL_MS = 500;

/** 等一下; 取消時馬上醒 */
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

export type ExportPhase = { kind: "filming"; job: ExportJob } | { kind: "packing" } | null;

/**
 * 匯出回放: 播一遍錄成影片, 同時請後端打包 log, 兩個放進同一個 zip 下載。
 * 只要其中一個就只下載那一個; log 拿不到時影片照樣存。
 * origin: 查詢範圍的開頭 (時鐘的時間是相對它的)
 */
export const useReplayExport = (o: { origin: number; clock: ReplayClock; stageRef: RefObject<HTMLElement | null>; background: string }) => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<ExportPhase>(null);
  const recorder = useRef<VideoRecorder | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** 播完 (或按停止) 時叫醒 film */
  const ended = useRef<(() => void) | null>(null);
  const { clock } = o;

  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !clock.playing) ended.current?.();
    wasPlaying.current = clock.playing;
  }, [clock.playing]);

  const filming = phase?.kind === "filming";
  useEffect(() => {
    if (!filming) return;
    // 分頁切到背景時瀏覽器不更新畫面: 影片跟著停, 回來再繼續
    const onVisible = () => (document.hidden ? recorder.current?.pause() : recorder.current?.resume());
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [filming]);

  const film = async (job: ExportJob, signal: AbortSignal): Promise<Video | null> => {
    if (!job.video) return null;
    const { speed, height } = job.video;
    clock.pause();
    clock.setSpeed(speed);
    clock.seek(job.from - o.origin);
    setPhase({ kind: "filming", job });
    await sleep(SETTLE_MS, signal);
    if (signal.aborted || !o.stageRef.current) return null;
    const rec = createRecorder(o.stageRef.current, { width: (height * 16) / 9, height }, o.background);
    if (!rec) {
      void message.warning(t("fleet_replay.record_unsupported"));
      return null;
    }
    recorder.current = rec;
    await new Promise<void>((resolve) => {
      ended.current = resolve;
      clock.play({ until: job.to - o.origin });
    });
    ended.current = null;
    await sleep(TAIL_MS, signal);
    recorder.current = null;
    return rec.stop();
  };

  const start = async (job: ExportJob) => {
    const ctl = new AbortController();
    abort.current = ctl;
    const before = { time: clock.timeRef.current, speed: clock.speed };
    if (!job.video) setPhase({ kind: "packing" });
    // 打包 log 跟錄影同時進行, 錄完通常就好了
    const packing = job.logs
      ? fetchReplayLogs({ from: job.from, to: job.to }, ctl.signal).then(
          (blob) => ({ blob, error: null }),
          (error: unknown) => ({ blob: null, error }),
        )
      : null;
    try {
      const video = await film(job, ctl.signal);
      if (job.video) {
        clock.setSpeed(before.speed);
        clock.seek(before.time);
      }
      if (ctl.signal.aborted) return;
      setPhase({ kind: "packing" });
      const packed = await packing;
      if (ctl.signal.aborted) return;
      const name = exportName(job);
      const file =
        packed?.blob && video
          ? { blob: await addVideo(packed.blob, video), name: `${name}.zip` }
          : packed?.blob
            ? { blob: packed.blob, name: `${name}.zip` }
            : video && { blob: video.blob, name: `${name}.${video.ext}` };
      if (file) {
        downloadBlob(file.blob, file.name);
        void message.success(t("fleet_replay.export_done", { name: file.name }));
      }
      if (packed?.error) {
        const reason = await exportErrorOf(packed.error);
        void message.error(
          reason === "missing" ? t("fleet_replay.export_logs_missing") : t("fleet_replay.export_logs_failed", { reason: reason ?? t("fleet_replay.export_no_answer") }),
          8,
        );
      }
    } catch (e) {
      console.error("[replay export]", e);
      void message.error(t("fleet_replay.export_failed"), 8);
    } finally {
      abort.current = null;
      setPhase(null);
    }
  };

  /** 停止並存檔: 錄到目前為止的留下來 */
  const stop = clock.pause;
  /** 取消: 影片和 log 都不要 */
  const { pause } = clock;
  const cancel = useCallback(() => {
    abort.current?.abort();
    pause();
    ended.current?.();
  }, [pause]);

  // 離開頁面就不錄了
  useEffect(
    () => () => {
      abort.current?.abort();
      ended.current?.();
    },
    [],
  );

  const onFrame = useCallback((gl: HTMLCanvasElement) => recorder.current?.frame(gl), []);

  return { phase, start, stop, cancel, onFrame };
};

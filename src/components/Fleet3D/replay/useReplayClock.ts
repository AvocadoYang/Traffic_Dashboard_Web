import { useCallback, useEffect, useRef, useState } from "react";

/** 兩幀之間最多算這麼久 (ms): 分頁切到背景時動畫會停, 回來不能一次跳掉一大段 */
const MAX_FRAME_MS = 250;
/** 畫面上的時間 (React) 多久更新一次; 車的位置每一幀自己讀 timeRef */
const SHOWN_EVERY_MS = 100;

/**
 * 回放的時鐘: 播到哪裡 (ms, 相對查詢範圍的開頭)、播放 / 暫停、倍速。
 * onFrame: 時間變了, 要畫下一幀。
 */
export const useReplayClock = (duration: number, onFrame: () => void) => {
  const timeRef = useRef(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(15);
  /** 播到這裡就停; null = 播到底 */
  const [until, setUntil] = useState<number | null>(null);
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  const seek = useCallback((ms: number) => {
    timeRef.current = ms;
    setTime(ms);
    frameRef.current();
  }, []);

  const play = useCallback((o: { until?: number } = {}) => {
    setUntil(o.until ?? null);
    setPlaying(true);
  }, []);
  const pause = useCallback(() => setPlaying(false), []);

  const end = until === null ? duration : Math.min(until, duration);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let shown = last;
    const tick = (now: number) => {
      timeRef.current = Math.min(end, timeRef.current + Math.min(now - last, MAX_FRAME_MS) * speed);
      last = now;
      frameRef.current();
      if (timeRef.current >= end) {
        setTime(timeRef.current);
        setPlaying(false);
        return;
      }
      if (now - shown > SHOWN_EVERY_MS) {
        shown = now;
        setTime(timeRef.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, end]);

  return { timeRef, time, playing, speed, setSpeed, seek, play, pause };
};

export type ReplayClock = ReturnType<typeof useReplayClock>;

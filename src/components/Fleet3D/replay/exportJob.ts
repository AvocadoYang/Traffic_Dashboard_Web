import type { TrackRange } from "@/api/useTrackArchive";
import type { WaitMark } from "./trafficAt";

/** 匯出一次要的東西: 哪一段時間、要不要影片 (幾倍速、多高)、要不要 log */
export type ExportJob = TrackRange & { video: { speed: number; height: number } | null; logs: boolean };

export const EXPORT_SPEEDS = [1, 5, 15, 60, 300];
/** 影片不要超過這麼久 (ms), 預設的速度照這個挑 */
const COMFORTABLE_MS = 90_000;
/** 選「這次等待」時前後多留多久, 看得到怎麼卡住、怎麼解開 */
const AROUND_WAIT_MS = 60_000;
const NEAR_MS = 5 * 60_000;
/** 查詢範圍不超過這麼久, 預設就匯出整段 */
const SHORT_RANGE_MS = 15 * 60_000;
/** 點時間軸的等待會跳到開始前幾秒, 那時候也算在看這次等待 */
const BEFORE_WAIT_MS = 15_000;

export type RangePreset = "wait" | "near" | "all";

const clip = (from: number, to: number, whole: TrackRange): TrackRange => ({ from: Math.max(from, whole.from), to: Math.min(to, whole.to) });

/** 正在看的那次等待 (互相等待優先); 沒有就是 null */
export const waitNear = (marks: readonly WaitMark[], at: number): WaitMark | null => {
  const near = marks.filter((m) => m.from - BEFORE_WAIT_MS <= at && at < m.to);
  return near.find((m) => m.mutual) ?? near[0] ?? null;
};

/** 每個快選的時間範圍; 沒有在看等待就沒有 wait, 跟整段一樣的不列 */
export const presetRanges = (whole: TrackRange, at: number, wait: WaitMark | null): Partial<Record<RangePreset, TrackRange>> => {
  const same = (r: TrackRange) => r.from === whole.from && r.to === whole.to;
  const around = wait && clip(wait.from - AROUND_WAIT_MS, wait.to + AROUND_WAIT_MS, whole);
  const near = clip(at - NEAR_MS, at + NEAR_MS, whole);
  return { ...(around && !same(around) ? { wait: around } : {}), ...(same(near) ? {} : { near }), all: whole };
};

/** 預設選哪一個: 正在看的等待; 範圍不長就整段, 不然前後 5 分鐘 */
export const defaultPreset = (whole: TrackRange, ranges: Partial<Record<RangePreset, TrackRange>>): RangePreset => {
  if (ranges.wait) return "wait";
  return ranges.near && whole.to - whole.from > SHORT_RANGE_MS ? "near" : "all";
};

/** 影片不會太久的最慢速度 */
export const defaultSpeed = ({ from, to }: TrackRange) => EXPORT_SPEEDS.find((s) => (to - from) / s <= COMFORTABLE_MS) ?? EXPORT_SPEEDS[EXPORT_SPEEDS.length - 1];

import type { TrackTrafficData } from "@/api/useTrackArchive";

/**
 * 回放到某個時間 (絕對時間, ms) 時的交管狀態: 誰在等誰、每台車佔著哪些路和點位、狀態文字。
 * 後端只記有變的時候, 所以都是找「那個時間以前的最後一筆」。
 */

/** at 當下的那一筆 (時間 <= at 的最後一筆); 還沒開始就是 null */
export const sampleAt = <T extends readonly [number, ...unknown[]]>(list: readonly T[], at: number): T | null => {
  let lo = -1;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid][0] <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo < 0 ? null : list[lo];
};

const covers = (s: { from: number; to: number | null }, at: number) => s.from <= at && (s.to === null || at < s.to);

export type WaitNow = {
  amrId: string;
  blockers: string[];
  locationId: string;
  reason: string;
  since: number;
  /** 互相等待 (死結) 的其中一台 */
  mutual: boolean;
};

/** 正在等路權的車, 等最久的在前面 */
export const waitsAt = (traffic: TrackTrafficData, at: number): WaitNow[] =>
  Object.entries(traffic.vehicles)
    .flatMap(([amrId, v]): WaitNow[] => {
      const w = sampleAt(v.waits, at)?.[1];
      if (!w) return [];
      const mutual = traffic.cycles.some((c) => covers(c, at) && c.amrIds.includes(amrId));
      return [{ amrId, blockers: w.by, locationId: w.loc, reason: w.why, since: w.since, mutual }];
    })
    .sort((a, b) => a.since - b.since);

export type ClaimNow = { amrId: string; roads: string[]; points: string[] };

/** 每台車佔著的路和點位 (沒佔任何地方的車不列) */
export const claimsAt = (traffic: TrackTrafficData, at: number): ClaimNow[] =>
  Object.entries(traffic.vehicles).flatMap(([amrId, v]): ClaimNow[] => {
    const c = sampleAt(v.claims, at);
    if (!c || (!c[1].length && !c[2].length)) return [];
    return [{ amrId, roads: c[1].map((i) => traffic.ids[i]), points: c[2].map((i) => traffic.ids[i]) }];
  });

const PAUSED = 1;
const OFFLINE = 2;

export const statusAt = (traffic: TrackTrafficData, amrId: string, at: number) => {
  const s = sampleAt(traffic.vehicles[amrId]?.status ?? [], at);
  return s ? { text: s[1], paused: !!(s[2] & PAUSED), offline: !!(s[2] & OFFLINE) } : null;
};

/** 時間軸上標出來的一段等待 */
export type WaitMark = {
  from: number;
  to: number;
  /** 到查詢結束還在等 */
  open: boolean;
  mutual: boolean;
  /** 相關的車: 在等的和擋路的 */
  amrIds: string[];
  /** 單純等待才有 (互相等待的每一台各等各的) */
  wait?: { amrId: string; blockers: string[]; locationId: string; reason: string };
};

/** 等不到這麼久的不標 (會車時等幾秒是正常的) */
export const MIN_WAIT_MS = 10_000;
export const MIN_MUTUAL_MS = 5_000;

/** 時間軸要標的等待; shown: 這台車在這段回放裡有沒有畫出來 */
export const waitMarks = (traffic: TrackTrafficData, shown: (amrId: string) => boolean): WaitMark[] => {
  const mutual = traffic.cycles.map(
    (c): WaitMark => ({ from: c.from, to: c.to ?? traffic.to, open: c.to === null, mutual: true, amrIds: c.amrIds }),
  );
  const single = traffic.spans.map(
    ({ amrId, blockers, locationId, reason, from, to }): WaitMark => ({
      from,
      to: to ?? traffic.to,
      open: to === null,
      mutual: false,
      amrIds: [amrId, ...blockers],
      wait: { amrId, blockers, locationId, reason },
    }),
  );
  return [
    ...mutual.filter((m) => m.to - m.from >= MIN_MUTUAL_MS),
    ...single.filter((m) => m.to - m.from >= MIN_WAIT_MS),
  ]
    .filter((m) => m.amrIds.some(shown))
    .sort((a, b) => a.from - b.from);
};

/**
 * 自動鏡頭這一刻該看哪幾台車: 有車在等就看在等的和擋路的 (互相等待優先, 再來是等最久的), 沒有就是 null (看全部)。
 * minMs: 等不到這麼久的不理 (播很快時一閃而過, 鏡頭跟著跳反而看不清楚)
 */
export const focusAt = (marks: readonly WaitMark[], at: number, minMs: number): string[] | null => {
  let best: WaitMark | null = null;
  for (const m of marks) {
    if (at < m.from || at >= m.to || m.to - m.from < minMs) continue;
    if (!best || Number(m.mutual) - Number(best.mutual) > 0 || (m.mutual === best.mutual && m.to - m.from > best.to - best.from)) best = m;
  }
  return best?.amrIds ?? null;
};

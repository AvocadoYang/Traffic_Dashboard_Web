// 製作名單 (成就頁最下面的「播放製作名單」) 的時間軸與名單內容
// 照片放在 public/credits/NN.jpg; 少了某張照片也照樣播, 那一段只剩雲海
// 只在 corning_7m / corning_502 分支上

import PHOTOS from "./photos.json";

// 照片清單 photos.json 由 scripts/credits/make-photos.py 產生: 依拍攝時間排序, 最後一張是結尾合照

export type SegmentSpec =
  | { kind: "opening"; dur: number }
  | { kind: "photo"; src: string; caption?: string | null; dur: number }
  | { kind: "finale"; src: string; caption?: string | null; dur: number };

export type Segment = SegmentSpec & { start: number; end: number };

const PHOTO_DUR = 6;

const SPECS: SegmentSpec[] = [
  { kind: "opening", dur: 9 },
  ...PHOTOS.slice(0, -1).map((p) => ({ kind: "photo" as const, src: p.src, caption: p.caption, dur: PHOTO_DUR })),
  ...PHOTOS.slice(-1).map((p) => ({ kind: "finale" as const, src: p.src, caption: p.caption, dur: 24 })),
];

export const TIMELINE: Segment[] = (() => {
  let t = 0;
  return SPECS.map((s) => {
    const seg = { ...s, start: t, end: t + s.dur } as Segment;
    t += s.dur;
    return seg;
  });
})();

export const TOTAL = TIMELINE[TIMELINE.length - 1].end;
export const FINALE_START = TIMELINE[TIMELINE.length - 1].start;
/** 名單從開場結束後開始捲, 在 finale 之前捲完 */
export const ROLL_START = TIMELINE[0].end + 2;
export const ROLL_END = FINALE_START - 1;

export const segmentAt = (t: number): Segment =>
  TIMELINE.find((s) => t >= s.start && t < s.end) ?? TIMELINE[TIMELINE.length - 1];

export const PHOTO_URLS = TIMELINE.filter(
  (s): s is Segment & { src: string } => s.kind === "photo" || s.kind === "finale",
).map((s) => s.src);

export type CreditBlock =
  | { type: "title"; text: string; sub?: string }
  | { type: "heading"; text: string }
  | { type: "name"; text: string }
  | { type: "line"; text: string }
  | { type: "gap" };

export const CREDITS: CreditBlock[] = [
  { type: "title", text: "QAMS", sub: "Fleet Core" },
  { type: "gap" },
  { type: "heading", text: "Development Team" },
  ...[
    "Jimmy",
    "Charlie",
    "Peter",
    "Lido",
    "Jack",
    "Nike",
    "Jerry",
    "Rem",
    "Andy",
    "Daniel",
    "Bosion",
    "John",
  ].map((text) => ({ type: "name" as const, text })),
  { type: "gap" },
  { type: "heading", text: "Special Thanks" },
  { type: "name", text: "George" },
  { type: "name", text: "Chris" },
  { type: "gap" },
  { type: "line", text: "以及每一台在夜裡跑完最後一趟的車" },
];

// ---- 小工具 ----
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
/** 在 [a, b] 這段時間內淡入淡出, fade 秒 */
export const window01 = (t: number, a: number, b: number, fade: number) =>
  Math.min(smooth((t - a) / fade), smooth((b - t) / fade));

/** 診斷包可勾選的分類; 代碼跟後端 services/Diagnostics/categories.ts 一致 */
export const LOG_CATEGORIES = [
  "charge_station",
  "vehicle",
  "mission",
  "peripheral",
  "system",
  "incident",
  "other",
] as const;
export type LogCategory = (typeof LOG_CATEGORIES)[number];

export const DB_CATEGORIES = [
  "missions",
  "alarms",
  "connection",
  "settings",
] as const;
export type DbCategory = (typeof DB_CATEGORIES)[number];

export type BundleSelection = { logs: LogCategory[]; db: DbCategory[] };

/**
 * 依問題類型快速勾選, 勾完還能自己增減。
 * 系統主紀錄跟設定變更每一種都帶: 多數問題要對照它們, 漏了就得請現場重抓。
 */
export const PRESETS = {
  charge: {
    logs: ["charge_station", "vehicle", "system"],
    db: ["missions", "alarms", "settings"],
  },
  vehicle: {
    logs: ["vehicle", "system", "incident"],
    db: ["missions", "alarms", "connection", "settings"],
  },
  mission: {
    logs: ["mission", "system"],
    db: ["missions", "alarms", "settings"],
  },
  peripheral: {
    logs: ["peripheral", "system"],
    db: ["missions", "alarms", "settings"],
  },
} as const satisfies Record<string, BundleSelection>;
export type PresetKey = keyof typeof PRESETS;

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v) => b.includes(v));

/** 目前的勾選剛好等於哪個快速勾選 */
export const matchPreset = (s: BundleSelection): PresetKey | undefined =>
  (Object.keys(PRESETS) as PresetKey[]).find(
    (key) =>
      sameSet(PRESETS[key].logs, s.logs) && sameSet(PRESETS[key].db, s.db),
  );

export const formatBytes = (bytes: number) => {
  if (bytes === 0) return "0 MB";
  const mb = bytes / 1024 / 1024;
  if (mb < 0.1) return "< 0.1 MB";
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
};

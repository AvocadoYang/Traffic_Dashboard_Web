import { atom, useAtom, useAtomValue } from "jotai";
import { useMemo } from "react";
import dayjs, { Dayjs } from "dayjs";

/**
 * 紀錄頁共用的篩選: 時間、車號、關鍵字。上面一條篩選列設定,
 * 系統告警 / 警告 / 異常 / E-stop 四張表同時套用, 方便對照同一個時間點、同一台車發生了什麼。
 * 不存 localStorage: 下次進來應該看到最新的紀錄, 不是上次查問題留下的條件。
 */
export type RecordFilter = {
  range: [Dayjs, Dayjs] | null;
  amrIds: string[];
  q: string;
};

export const EMPTY_RECORD_FILTER: RecordFilter = { range: null, amrIds: [], q: "" };

export const recordFilterAtom = atom<RecordFilter>(EMPTY_RECORD_FILTER);

/** 送給後端的參數 (時間精度到分鐘: 起點取該分鐘 00 秒、終點取 59 秒) */
export type RecordFilterParams = {
  start?: string;
  end?: string;
  amrIds?: string;
  q?: string;
};

export const toFilterParams = (f: RecordFilter): RecordFilterParams => ({
  start: f.range?.[0].startOf("minute").toISOString(),
  end: f.range?.[1].endOf("minute").toISOString(),
  amrIds: f.amrIds.length ? f.amrIds.join(",") : undefined,
  q: f.q.trim() || undefined,
});

export const useRecordFilterParams = () => {
  const filter = useAtomValue(recordFilterAtom);
  return useMemo(() => toFilterParams(filter), [filter]);
};

export const isFilterActive = (f: RecordFilter) =>
  !!f.range || f.amrIds.length > 0 || f.q.trim() !== "";

/** 點表格裡的時間: 看那個時間點前後幾分鐘 */
export const AROUND_MINUTES = 5;

/** 點表格裡的車號 / 時間時改篩選用 */
export const useRecordFilterActions = () => {
  const [, setFilter] = useAtom(recordFilterAtom);
  return useMemo(
    () => ({
      addAmr: (id: string) =>
        setFilter((f) => (f.amrIds.includes(id) ? f : { ...f, amrIds: [...f.amrIds, id] })),
      around: (time: Date | string) => {
        const t = dayjs(time);
        setFilter((f) => ({
          ...f,
          range: [t.subtract(AROUND_MINUTES, "minute"), t.add(AROUND_MINUTES, "minute")],
        }));
      },
    }),
    [setFilter],
  );
};

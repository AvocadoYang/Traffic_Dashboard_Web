import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    message: z.string(),
    level: z.number(),
    tstamp: z.coerce.date(),
    system_alarm_id: z.number(),
    // 舊後端沒有這兩個欄位時給預設值
    category: z.string().optional().default(""),
    amrIds: z.array(z.string()).optional().default([]),
  }),
);

/** 紀錄頁共用篩選 (見 pages/Records/recordFilter); amrIds 逗號分隔 */
export type HistoryRange = {
  start?: string;
  end?: string;
  amrIds?: string;
  q?: string;
};

const getData = async (page = 1, pageSize = 50, range: HistoryRange = {}) => {
  const { data } = await client.get("api/records/system-alarm-history", {
    params: { page, pageSize, ...range },
  });

  return schema.parseAsync(data.data).then((validated) => ({
    data: validated,
    total: data.total,
    storageSizeMb: data.storageSizeMb,
  }));
};

const useSystemAlarmHhistory = (
  page: number,
  pageSize: number,
  range: HistoryRange = {},
) => {
  return useQuery({
    queryKey: [
      "system-alarm-history",
      page,
      pageSize,
      range.start,
      range.end,
      range.amrIds,
      range.q,
    ],
    queryFn: () => getData(page, pageSize, range),
    refetchInterval: 3000,
  });
};

export default useSystemAlarmHhistory;

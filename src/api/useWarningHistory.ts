import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    warning_id: z.number(),
    amr_id: z.string().optional().default(""),
    createdAt: z.coerce.date(),
    warning: z.object({
      info_ch: z.string(),
    }),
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
  const { data } = await client.get("api/records/warning-history", {
    params: { page, pageSize, ...range },
  });

  return schema.parseAsync(data.data).then((validated) => ({
    data: validated,
    total: data.total,
    storageSizeMb: data.storageSizeMb,
  }));
};

const useWarningHistory = (
  page: number,
  pageSize: number,
  range: HistoryRange = {},
) => {
  return useQuery({
    queryKey: [
      "warning-history",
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

export default useWarningHistory;

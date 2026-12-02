import { array, object, string, number, date } from "yup";
import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";

const schema = array(
  object({
    id: string().required(),
    message: string().required(),
    level: number().required(),
    tstamp: date().required(),
    system_alarm_id: number().required(),
    // 舊後端沒有這兩個欄位時給預設值
    category: string().default(""),
    amrIds: array(string().required()).default([]),
  }),
).required();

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

  return schema
    .validate(data.data, { stripUnknown: true })
    .then((validated) => ({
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
    queryKey: ["system-alarm-history", page, pageSize, range.start, range.end, range.amrIds, range.q],
    queryFn: () => getData(page, pageSize, range),
    refetchInterval: 3000,
  });
};

export default useSystemAlarmHhistory;

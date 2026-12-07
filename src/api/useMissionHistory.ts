// useAllMissionHistory.ts
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

// 是誰、從哪台電腦派的 / 取消的; 系統自己派的任務跟舊資料是 null
const actionSourceSchema = z
  .object({
    account: z.string().optional(),
    ip: z.string().optional(),
    clientId: z.string().optional(),
    clientName: z.string().optional(),
  })
  .nullable()
  .default(null);

const missionSchema = z.object({
  pagination: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
  }),
  data: z
    .array(
      z.object({
        id: z.string(),
        order: z.number().nullish(),
        priority: z.number().nullish(),
        send_by: z.number(),
        send_source: actionSourceSchema,
        cancel_source: actionSourceSchema,
        // 能重新派發的紀錄才有: 要派的任務名稱跟預設的車
        redispatch: z
          .object({
            titleName: z.string(),
            amrId: z.string(),
          })
          .nullable()
          .default(null),
        amrId: z.string(),
        status: z.number(),
        full_name: z.array(z.string().optional()),
        category: z.array(z.string().optional()),
        sub_name: z.string().nullish(),
        manualMode: z.boolean(),
        emergencyBtn: z.boolean(),
        recoveryBtn: z.boolean(),
        createdAt: z.coerce.date().nullish(),
        assignedAt: z.coerce.date().nullish(),
        startedAt: z.coerce.date().nullish(),
        completedAt: z.coerce.date().nullish(),
        warningIdList: z.array(z.number().optional()).nullish(),
        batteryCost: z.number(),
        batteryRateWhenStarted: z.number(),
        totalDistanceTraveled: z.number(),
        cancel_reason: z.number().nullish(),
        dispatch_reason: z.number().nullish().default(null),
        dispatch_detail: z
          .object({
            summary: z.string().optional(),
            facts: z
              .array(
                z.object({
                  label: z.string(),
                  value: z.string().optional().default(""),
                }),
              )
              .optional(),
          })
          .nullable()
          .default(null),
        info: z.string().nullish(),
        message: z.string().nullish(),
        // 這個任務搬過幾筆貨 / 有幾次人工介入 (直接下一動)
        cargoCount: z.number().optional().default(0),
        manualCount: z.number().optional().default(0),
        // 放貨端「車開到才預約」拆成兩筆: 後半 / 前半是哪一筆任務
        // 每一步的時間 (毫秒時間戳); 舊任務是 null
        step_timing: z
          .array(
            z.object({
              step: z.number(),
              type: z.string().optional(),
              locationId: z.number().optional(),
              startedAt: z.number(),
              sentAt: z.number().optional(),
              doneAt: z.number(),
            }),
          )
          .nullish()
          .default(null),
        splitTo: z.string().nullish(),
        splitFrom: z.string().nullish(),
      }),
    )
    .optional(),
});

/** 任務歷史的分類篩選; 跟後端 missionHistoryFilter.ts 對應, 多選都是「符合任一」 */
export type MissionHistoryFilter = {
  status?: number[];
  kind?: string[];
  amrIds?: string[];
  sendBy?: number[];
  priority?: number[];
  cancelReason?: number[];
  dispatchReason?: number[];
  flags?: string[];
};

type MissionHistoryParams = MissionHistoryFilter & {
  page?: number;
  pageSize?: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
};

const normalizeSearch = (search?: string) => search?.trim() || undefined;

/** 多選用逗號串起來 (status=1,3); 空的就不送 */
const csv = (list?: (string | number)[]) =>
  list?.length ? [...list].sort().join(",") : undefined;

/** 篩選條件轉成 query string 參數, 列表跟匯出共用 */
export const missionFilterParams = (f: MissionHistoryFilter) => ({
  status: csv(f.status),
  kind: csv(f.kind),
  amrIds: csv(f.amrIds),
  sendBy: csv(f.sendBy),
  priority: csv(f.priority),
  cancelReason: csv(f.cancelReason),
  dispatchReason: csv(f.dispatchReason),
  flags: csv(f.flags),
});

const getAllMission = async (params: MissionHistoryParams = {}) => {
  const { data } = await client.get<unknown>("api/missions/mission-history", {
    params: {
      page: params.page,
      pageSize: params.pageSize,
      search: normalizeSearch(params.search),
      dateFrom: params.dateFrom,
      dateTo: params.dateTo,
      ...missionFilterParams(params),
    },
  });
  const parsed = await missionSchema.parseAsync(data);
  return parsed;
};

const useAllMissionHistory = (params: MissionHistoryParams = {}) => {
  const search = normalizeSearch(params.search);
  return useQuery({
    queryKey: [
      "mission-history",
      params.page,
      params.pageSize,
      search,
      params.dateFrom,
      params.dateTo,
      missionFilterParams(params),
    ],
    queryFn: () => getAllMission({ ...params, search }),
    retry: 2,
    staleTime: 5 * 60 * 1000, // 5 minutes
    placeholderData: keepPreviousData,
  });
};

export default useAllMissionHistory;

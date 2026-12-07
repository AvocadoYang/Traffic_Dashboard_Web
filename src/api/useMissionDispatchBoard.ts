import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export type DispatchButtonType = "NORMAL" | "DYNAMIC" | "MIR" | "TRANSFER";

export interface DispatchButton {
  id: string;
  page_id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  color: string;
  fontColor: string;
  fontSize: number;
  fontWeight: number;
  dispatch_type: DispatchButtonType;
  amrId: string | null;
  missionTitleId: string | null;
  ept_s: string | null;
  ept_d: string | null;
  missionName: string | null;
  /** dispatch_type = TRANSFER: 按下去執行的區域搬運規則 */
  transfer_rule_id: string | null;
  priority: number;
}

export type DispatchWidgetType =
  | "MISSION_LIST"
  | "AMR_STATUS"
  | "MAP_VIEW"
  | "TEXT"
  | "QUICK_MISSION"
  | "STATS_CHART";

// 跟後端 missionDispatchBoardRouter.ts 的 STATS_METRICS 對應，要加新圖表
// 兩邊的清單都要加。
export const STATS_METRICS = [
  "status_distribution",
  "throughput",
  "amr_mission_ranking",
  "amr_distance_ranking",
  "duration_breakdown",
  "cancel_reason",
  "category_breakdown",
  "charging_trend",
  "send_by_breakdown",
  "battery_cost_ranking",
  "route_cycle_breakdown",
  "fleet_utilization",
] as const;
export type StatsMetric = (typeof STATS_METRICS)[number];

// 存 i18n key，不是直接存中文字串——跟 AmrStatusWidgetCard.tsx 的
// AMR_STATUS_FIELD_LABEL_KEY 同一個做法，使用的地方自己呼叫 t() 轉語言。
export const STATS_METRIC_LABEL_KEY = {
  status_distribution: "mission_dispatch_board.metric_status_distribution",
  throughput: "mission_dispatch_board.metric_throughput",
  amr_mission_ranking: "mission_dispatch_board.metric_amr_mission_ranking",
  amr_distance_ranking: "mission_dispatch_board.metric_amr_distance_ranking",
  duration_breakdown: "mission_dispatch_board.metric_duration_breakdown",
  cancel_reason: "mission_dispatch_board.metric_cancel_reason",
  category_breakdown: "mission_dispatch_board.metric_category_breakdown",
  charging_trend: "mission_dispatch_board.metric_charging_trend",
  send_by_breakdown: "mission_dispatch_board.metric_send_by_breakdown",
  battery_cost_ranking: "mission_dispatch_board.metric_battery_cost_ranking",
  route_cycle_breakdown: "mission_dispatch_board.metric_route_cycle_breakdown",
  fleet_utilization: "mission_dispatch_board.metric_fleet_utilization",
} as const satisfies Record<StatsMetric, string>;

export type StatsRangeMode = "relative" | "absolute";

export interface StatsChartConfig {
  metric: StatsMetric;
  dateRangeDays: number;
  // rangeMode 沒設定時視同 "relative"（近 dateRangeDays 天）；"absolute"
  // 則改用 startDate ~ endDate 這個固定區間，兩者為 "YYYY-MM-DD" 字串。
  rangeMode?: StatsRangeMode;
  startDate?: string | null;
  endDate?: string | null;
}

export interface DispatchWidget {
  id: string;
  page_id: string;
  widget_type: DispatchWidgetType;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string | null;
  amrId: string | null;
  fontColor: string | null;
  fontSize: number | null;
  fontWeight: number | null;
  visibleFields: string[] | null;
  chartConfig: StatsChartConfig | null;
}

export interface DispatchPage {
  id: string;
  name: string;
  order: number;
  buttons: DispatchButton[];
  widgets: DispatchWidget[];
  cellColors: Record<string, string>;
}

const buttonSchema = z.looseObject({
  id: z.string(),
  page_id: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  label: z.string(),
  color: z.string(),
  fontColor: z.string(),
  fontSize: z.number(),
  fontWeight: z.number(),
  dispatch_type: z.enum(["NORMAL", "DYNAMIC", "MIR", "TRANSFER"]),
  amrId: z.string().nullish().default(null),
  missionTitleId: z.string().nullish().default(null),
  ept_s: z.string().nullish().default(null),
  ept_d: z.string().nullish().default(null),
  missionName: z.string().nullish().default(null),
  transfer_rule_id: z.string().nullish().default(null),
  priority: z.number(),
});

const widgetSchema = z.looseObject({
  id: z.string(),
  page_id: z.string(),
  widget_type: z.enum([
    "MISSION_LIST",
    "AMR_STATUS",
    "MAP_VIEW",
    "TEXT",
    "QUICK_MISSION",
    "STATS_CHART",
  ]),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  title: z.string().nullish().default(null),
  amrId: z.string().nullish().default(null),
  fontColor: z.string().nullish().default(null),
  fontSize: z.number().nullish().default(null),
  fontWeight: z.number().nullish().default(null),
  visibleFields: z.array(z.string()).nullish().default(null),
  chartConfig: z
    .looseObject({
      metric: z.custom<StatsMetric>((v) =>
        ([...STATS_METRICS] as readonly unknown[]).includes(v),
      ),
      dateRangeDays: z.number(),
      rangeMode: z.enum(["relative", "absolute"]).nullish().default("relative"),
      startDate: z.string().nullish().default(null),
      endDate: z.string().nullish().default(null),
    })
    .nullable()
    .default(null),
});

const pageSchema = z.array(
  z.looseObject({
    id: z.string(),
    name: z.string(),
    order: z.number(),
    buttons: z.array(buttonSchema),
    widgets: z.array(widgetSchema),
    cellColors: z.looseObject({}).nullable().default(null),
  }),
);

const getDispatchPages = async () => {
  const { data } = await client.get<unknown>("api/setting/dispatch-page");
  const pages = (await pageSchema.parseAsync(data)) as DispatchPage[];
  return pages.map((page) => ({
    ...page,
    cellColors: page.cellColors ?? {},
  }));
};

export const DISPATCH_PAGE_QUERY_KEY = ["dispatch-page"];

const useMissionDispatchPages = () => {
  return useQuery({
    queryKey: DISPATCH_PAGE_QUERY_KEY,
    queryFn: getDispatchPages,
  });
};

export default useMissionDispatchPages;

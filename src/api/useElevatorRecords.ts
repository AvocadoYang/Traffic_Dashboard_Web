import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export const ELEVATOR_STATUSES = [
  "RUNNING",
  "COMPLETED",
  "FORCE_RESET",
  "INTERRUPTED",
] as const;

export const ELEVATOR_DISPOSITIONS = [
  "PICKED_BY_MISSION",
  "REMOVED_BY_PAC",
  "REMOVED_MANUALLY",
  "FLOWED_TO_PORT",
  "IN_ELEVATOR",
  "MOVED_OTHER",
  "CARGO_DELETED",
  "NO_CARGO",
] as const;

export const PICKUP_SOURCES = [
  "PAC",
  "RCS",
  "USER",
  "OTHER",
  "UNKNOWN",
] as const;

export const TRIGGER_TYPES = ["SIGNAL", "MANUAL", "TEST", "UNKNOWN"] as const;

// yup 0.32 的 string().nullable() 也收 undefined, 所以是 nullish; 沒給時補 null
const text = () => z.string().nullish().default(null);

const recordSchema = z.object({
  id: z.string(),
  trigger_type: z.enum(TRIGGER_TYPES),
  trigger_source: z
    .object({
      account: z.string().optional(),
      clientName: z.string().optional(),
      ip: z.string().optional(),
    })
    .nullish()
    .default(null),
  status: z.enum(ELEVATOR_STATUSES),
  started_at: z.string(),
  ended_at: text(),
  barcode_result: text(),
  barcode: text(),
  barcode_read_count: z.number(),
  barcode_invalid_reads: z
    .array(z.object({ data: z.string().default(""), at: z.string() }))
    .nullish()
    .default(null),
  fork_mission_id: text(),
  fork_mission_type: text(),
  mission_create_failed_at: text(),
  fork_mission_canceled: z.boolean(),
  fork_amr_id: text(),
  fork_success: z.boolean().nullish().default(null),
  fork_type: text(),
  fork_gen: text(),
  final_type: text(),
  fork_at: text(),
  cargo_info_id: text(),
  disposition: z.object({
    type: z.enum(ELEVATOR_DISPOSITIONS),
    at: text(),
    missionId: text(),
    amrId: text(),
    source: z
      .custom<(typeof PICKUP_SOURCES)[number]>()
      .nullish()
      .default(null),
  }),
  cargo_history: z.array(
    z.object({
      action: z.string(),
      actor: text(),
      description: text(),
      mission_id: text(),
      timestamp: z.string(),
    }),
  ),
});

const schema = z.object({
  data: z.array(recordSchema),
  total: z.number(),
  truncated: z.boolean(),
});

export type ElevatorRecord = z.infer<typeof recordSchema>;

export type ElevatorRecordFilter = {
  from?: number;
  to?: number;
  barcode?: string;
  missionId?: string;
  status?: (typeof ELEVATOR_STATUSES)[number];
  disposition?: (typeof ELEVATOR_DISPOSITIONS)[number];
  source?: (typeof PICKUP_SOURCES)[number];
};

/** 後端一次最多給這麼多筆, 匯出用 */
export const EXPORT_LIMIT = 5000;

export const getElevatorRecords = async (
  page: number,
  pageSize: number,
  filter: ElevatorRecordFilter,
) => {
  const params = Object.fromEntries(
    Object.entries({ ...filter, page, pageSize }).filter(([, v]) => !!v),
  );
  const { data } = await client.get<unknown>("api/corning/elevator-records", {
    params,
  });
  return schema.parseAsync(data);
};

const useElevatorRecords = (
  page: number,
  pageSize: number,
  filter: ElevatorRecordFilter,
) =>
  useQuery({
    queryKey: ["elevator-records", page, pageSize, filter],
    queryFn: () => getElevatorRecords(page, pageSize, filter),
    placeholderData: keepPreviousData,
    refetchInterval: 10000,
  });

export default useElevatorRecords;

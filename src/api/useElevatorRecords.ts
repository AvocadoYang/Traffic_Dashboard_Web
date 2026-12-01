import { useQuery } from "@tanstack/react-query";
import { array, boolean, InferType, mixed, number, object, string } from "yup";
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

const text = () => string().nullable().default(null);

const oneOfList = <T extends string>(values: readonly T[]) =>
  mixed<T>()
    .oneOf([...values])
    .required();

const recordSchema = object({
  id: string().required(),
  trigger_type: oneOfList(TRIGGER_TYPES),
  trigger_source: object({ account: string(), clientName: string(), ip: string() })
    .nullable()
    .default(null),
  status: oneOfList(ELEVATOR_STATUSES),
  started_at: string().required(),
  ended_at: text(),
  barcode_result: text(),
  barcode: text(),
  barcode_read_count: number().required(),
  barcode_invalid_reads: array(
    object({ data: string().default(""), at: string().required() }).required(),
  )
    .nullable()
    .default(null),
  fork_mission_id: text(),
  fork_mission_type: text(),
  mission_create_failed_at: text(),
  fork_mission_canceled: boolean().required(),
  fork_amr_id: text(),
  fork_success: boolean().nullable().default(null),
  fork_type: text(),
  fork_gen: text(),
  final_type: text(),
  fork_at: text(),
  cargo_info_id: text(),
  disposition: object({
    type: oneOfList(ELEVATOR_DISPOSITIONS),
    at: text(),
    missionId: text(),
    amrId: text(),
    source: mixed<(typeof PICKUP_SOURCES)[number]>()
      .nullable()
      .default(null),
  }).required(),
  cargo_history: array(
    object({
      action: string().required(),
      actor: text(),
      description: text(),
      mission_id: text(),
      timestamp: string().required(),
    }).required(),
  ).required(),
}).required();

const schema = object({
  data: array(recordSchema).required(),
  total: number().required(),
  truncated: boolean().required(),
}).required();

export type ElevatorRecord = InferType<typeof recordSchema>;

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
  return schema.validate(data, { stripUnknown: true });
};

const useElevatorRecords = (
  page: number,
  pageSize: number,
  filter: ElevatorRecordFilter,
) =>
  useQuery({
    queryKey: ["elevator-records", page, pageSize, filter],
    queryFn: () => getElevatorRecords(page, pageSize, filter),
    keepPreviousData: true,
    refetchInterval: 10000,
  });

export default useElevatorRecords;

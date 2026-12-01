import { useQuery } from "@tanstack/react-query";
import { array, number, object, string } from "yup";
import client from "@/api/axiosClient";
import type { LogCategory } from "./diagnosticOptions";

const schema = object({
  maxBytes: number().required(),
  categories: array(
    object({
      id: string().required(),
      files: number().required(),
      bytes: number().required(),
    }).required(),
  ).required(),
  collectedBytes: number().required(),
  truncated: array(
    object({
      file: string().required(),
      originalBytes: number().required(),
      keptBytes: number().required(),
    }).required(),
  ).required(),
  skipped: array(
    object({
      file: string().required(),
      bytes: number().required(),
    }).required(),
  ).required(),
}).required();

/** 下載前的大小預估 (壓縮前); logs 沒給 = 全部分類 */
const useDiagnosticEstimate = (hours: number, logs?: LogCategory[]) =>
  useQuery({
    queryKey: ["diagnostic-estimate", hours, logs ? [...logs].sort() : "all"],
    queryFn: async () => {
      const { data } = await client.get<unknown>(
        "api/setting/diagnostic-bundle/estimate",
        { params: { hours, logs: logs?.join(",") } },
      );
      return schema.validate(data, { stripUnknown: true });
    },
    keepPreviousData: true,
    retry: false,
  });

export default useDiagnosticEstimate;

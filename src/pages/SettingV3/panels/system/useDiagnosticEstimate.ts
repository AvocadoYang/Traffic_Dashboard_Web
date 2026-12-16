import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "@/api/axiosClient";
import type { LogCategory } from "./diagnosticOptions";

const schema = z.object({
  maxBytes: z.number(),
  categories: z.array(
    z.object({
      id: z.string(),
      files: z.number(),
      bytes: z.number(),
    }),
  ),
  collectedBytes: z.number(),
  truncated: z.array(
    z.object({
      file: z.string(),
      originalBytes: z.number(),
      keptBytes: z.number(),
    }),
  ),
  skipped: z.array(
    z.object({
      file: z.string(),
      bytes: z.number(),
    }),
  ),
});

/** 下載前的大小預估 (壓縮前); logs 沒給 = 全部分類 */
const useDiagnosticEstimate = (hours: number, logs?: LogCategory[]) =>
  useQuery({
    queryKey: ["diagnostic-estimate", hours, logs ? [...logs].sort() : "all"],
    queryFn: async () => {
      const { data } = await client.get<unknown>(
        "api/setting/diagnostic-bundle/estimate",
        { params: { hours, logs: logs?.join(",") } },
      );
      return schema.parseAsync(data);
    },
    placeholderData: keepPreviousData,
    retry: false,
  });

export default useDiagnosticEstimate;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const versionSchema = z.array(
  z.object({
    id: z.number(),
    is_open_buzzer: z.boolean(),
    info_ch: z.string(),
    info_en: z.string(),
    solution_ch: z.string().optional(),
    solution_en: z.string().optional(),
  }),
);

const getTable = async () => {
  const { data } = await client.get<unknown>("api/setting/warning_list");

  const validatedData = await versionSchema.parseAsync(data);
  return validatedData;
};

const useWarningTable = () => {
  return useQuery({ queryKey: ["warning-table"], queryFn: getTable });
};

export default useWarningTable;

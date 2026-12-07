import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const versionSchema = z
  .array(
    z.object({
      id: z.string(),
      createAt: z.string(),
      dbPath: z.string(),
    }),
  )
  .optional();

const getVersion = async () => {
  const { data } = await client.get<unknown>("api/setting/backup-file");

  const validatedData = await versionSchema.parseAsync(data);
  return validatedData;
};

const useVersion = () => {
  return useQuery({ queryKey: ["version"], queryFn: getVersion });
};

export default useVersion;

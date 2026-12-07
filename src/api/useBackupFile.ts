import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  success: z.boolean(),
  totalSize: z.number(),
  backups: z.array(
    z
      .object({
        file: z.string().optional(),
        fullPath: z.string().optional(),
        size: z.number().optional(),
        createdAt: z.coerce.date().optional(),
      })
      .prefault({}),
  ),
});

const getBackup = async () => {
  const { data } = await client.get<unknown>("api/setting/backup");

  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useBackup = () => {
  return useQuery({
    queryKey: ["backup"],
    queryFn: getBackup,
  });
};

export default useBackup;

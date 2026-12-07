import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const yawSchema = z
  .array(
    z.object({
      id: z.string(),
      yaw: z.number(),
    }),
  )
  .optional();

const getYaw = async () => {
  const { data } = await client.get<unknown>("api/setting/all-yaw");

  const validatedData = await yawSchema.parseAsync(data);
  return validatedData;
};

const useYaw = () => {
  return useQuery({ queryKey: ["yaw"], queryFn: getYaw });
};

export type YawType = z.infer<typeof yawSchema>;

export type YawTypeWithoutList = {
  id: string;
  yaw: number;
};

export default useYaw;

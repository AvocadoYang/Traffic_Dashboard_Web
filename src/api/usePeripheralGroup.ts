import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullish(),
      peripherals: z
        .array(
          z
            .object({
              id: z.string().optional(),
              name: z.string().optional(),
              type: z.string().optional(),
            })
            .prefault({}),
        )
        .optional(),
    }),
  )
  .optional();

const getData = async () => {
  const { data } = await client.get<unknown>("api/setting/peripheral-group");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

export type PeripheralGroupName = {
  id: string;
  name: string;
  description: string | null;
  peripherals: {
    id: string;
    name: string;
    type: string;
  }[];
};

const usePeripheralGroup = () => {
  return useQuery({
    queryKey: ["peripheral-group"],
    queryFn: getData,
  });
};

export default usePeripheralGroup;

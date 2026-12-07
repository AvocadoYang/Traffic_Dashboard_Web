import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      group_name: z.string(),
      isUsing: z.boolean().optional(),
      active_map_id: z.string().nullish(),
      maps: z
        .array(
          z
            .object({
              id: z.string().optional(),
              fileName: z.string().optional(),
            })
            .prefault({}),
        )
        .optional(),
    }),
  )
  .optional();

const getData = async () => {
  const { data } = await client.get<unknown>("api/setting/map-group");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

export type MapGroupName = {
  id: string;
  group_name: string;
  isUsing: boolean;
  active_map_id?: string | null;
  maps: {
    id: string;
    fileName: string;
  }[];
};

const useMapGroup = () => {
  return useQuery({
    queryKey: ["map-group"],
    queryFn: getData,
  });
};

export default useMapGroup;

import { z } from "zod";
import client from "./axiosClient";
import { useQuery } from "@tanstack/react-query";

const getFootprint = async () => {
  const { data } = await client.get<unknown>("api/setting/all-footprint");

  const schema = () =>
    z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        config_id: z.string(),
        created_by: z.string().optional(),
        footprint_points: z.string(),
        height: z.string(),
      }),
    );

  return schema().parseAsync(data);
};

export const useFootprint = () => {
  return useQuery({
    queryKey: ["footprint"],
    queryFn: getFootprint,
  });
};

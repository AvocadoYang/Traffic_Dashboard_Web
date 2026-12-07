import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";
import { z } from "zod";

const schema = z.looseObject({
  allMap: z.array(
    z.looseObject({
      id: z.string(),
      isUsing: z.boolean(),
      fileName: z.string(),
      imagePath: z.string(),
      mapOriginX: z.number(),
      mapOriginY: z.number(),
      mapWidth: z.number(),
      mapHeight: z.number(),
      scale: z.number(),
      scrollX: z.number(),
      scrollY: z.number(),
      floor: z.number(),
      resolution: z.number().optional(),
      map_group_id: z.string().nullish(),
      group: z
        .looseObject({
          id: z.string(),
          group_name: z.string(),
          isUsing: z.boolean().optional(),
          active_map_id: z.string().nullish(),
        })
        .nullable(),
    }),
  ),
  systemFilePath: z.string(),
});

const getAllMapInfo = async () => {
  const { data } = await client.get<unknown>("api/setting/get-allMapData");
  const validateData = await schema
    .parseAsync(data)
    .catch(() => console.log("useAllMapInfo error"));
  return validateData;
};

const useAllMapInfo = () => {
  return useQuery({
    queryKey: ["all-map-Info"],
    queryFn: getAllMapInfo,
  });
};

export default useAllMapInfo;

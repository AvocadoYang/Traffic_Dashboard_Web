import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { locationSchema, roadSchema, zoneSchema } from "./schemas/mapEntities";
import client from "./axiosClient";

const schema = z.object({
  groupId: z.string().nullish(),
  groupName: z.string().nullish(),
  maps: z.array(
    z.object({
      mapId: z.string(),
      fileName: z.string(),
      floor: z.number(),
      locations: z.array(locationSchema),
      roads: z.array(roadSchema),
      zones: z.array(zoneSchema),
    }),
  ),
});

const getActiveGroupResources = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/map-group/active-resources",
  );
  return schema.parseAsync(data);
};

export type ActiveGroupResources = z.infer<typeof schema>;

// 使用中群組內「每張地圖各自的」點位/路徑/區域, 給地圖資料夾式表格用。
const useActiveGroupResources = () => {
  return useQuery({
    queryKey: ["active-group-resources"],
    queryFn: getActiveGroupResources,
  });
};

export default useActiveGroupResources;

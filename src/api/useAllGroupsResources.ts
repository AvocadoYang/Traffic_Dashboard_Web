import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { locationSchema, roadSchema, zoneSchema } from "./schemas/mapEntities";
import client from "./axiosClient";

// 版本碼:只有這支列表 API 會給。編輯時原樣帶回後端,後端用它發現這筆資料
// 在打開編輯之後被別人改過。
const withRev = { rev: z.string().optional() };

const schema = z.object({
  groups: z.array(
    z.object({
      groupId: z.string(),
      groupName: z.string(),
      isUsing: z.boolean(),
      maps: z.array(
        z.object({
          mapId: z.string(),
          fileName: z.string(),
          floor: z.number(),
          locations: z.array(locationSchema.extend(withRev)),
          roads: z.array(roadSchema.extend(withRev)),
          zones: z.array(zoneSchema.extend(withRev)),
        }),
      ),
    }),
  ),
});

export type AllGroupsResources = z.infer<typeof schema>;

const getAllGroupsResources = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/map-group/all-resources",
  );
  return schema.parseAsync(data);
};

// 所有地圖群組(不只使用中群組)各自底下每張地圖的點位/路徑/區域,
// 給資料夾式表格做「群組 -> 地圖」兩層瀏覽用。
const useAllGroupsResources = () => {
  return useQuery({
    queryKey: ["all-groups-resources"],
    queryFn: getAllGroupsResources,
  });
};

export default useAllGroupsResources;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    fileName: z.string(),
    mapOriginX: z.number(),
    mapOriginY: z.number(),
    mapWidth: z.number(),
    mapHeight: z.number(),
    scale: z.number(),
    scrollX: z.number(),
    scrollY: z.number(),
    map_group_id: z.string().nullish(),
    map_group_name: z.string().nullish(),
    floor: z.number(),
  }),
);

const getMapList = async () => {
  const { data } = await client.get<unknown>("api/map/list");
  return schema.parseAsync(data);
};

export type MapListItem = {
  id: string;
  fileName: string;
  mapOriginX: number;
  mapOriginY: number;
  mapWidth: number;
  mapHeight: number;
  scale: number;
  scrollX: number;
  scrollY: number;
  map_group_id?: string | null;
  map_group_name?: string | null;
  floor: number;
};

// 使用中群組內「所有」地圖的基本 metadata, 給地圖選擇器與資料夾式表格列出地圖清單用。
const useMapList = () => {
  return useQuery({
    queryKey: ["map-list"],
    queryFn: getMapList,
  });
};

export default useMapList;

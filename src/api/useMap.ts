import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { z } from "zod";
import { currentMapIdAtom } from "@/atoms/map/mapSelectionAtoms";
import {
  annotationSchema,
  locationSchema,
  roadSchema,
  zoneSchema,
} from "./schemas/mapEntities";
import api from "./axiosClient";

const schema = z.object({
  locations: z.array(locationSchema),
  roads: z.array(roadSchema),
  zones: z.array(zoneSchema),
  // 舊版後端沒有這兩個欄位
  mapId: z.string().nullish().default(null),
  annotations: z.array(annotationSchema).optional().default([]),
  mapWidth: z.number(),
  mapHeight: z.number(),
  mapOriginX: z.number(),
  mapOriginY: z.number(),
  mapResolution: z.number().positive(),
  imageUrl: z.string().optional(),
  scale: z.number(),
  scrollX: z.number(),
  scrollY: z.number(),
});

const getMap = async (mapId: string | null) => {
  const { data } = await api.get<unknown>("/api/map", {
    params: mapId ? { mapId } : undefined,
  });
  const parsed = await schema.parseAsync(data);
  if (parsed.imageUrl) {
    const baseUrl = `${window.location.origin}`
      .replace("localhost", location.hostname)
      .replace(/:5173/, ":4000")
      .replace(/\/+$/, "");

    const path = parsed.imageUrl.replace(/^\/+/, "");

    parsed.imageUrl = `${baseUrl}/${path}`;
  }

  // console.log(parsed.imageUrl,'papsappsa')

  return parsed;
};

// 群組啟用後底下所有地圖都算使用中, 但畫布一次只渲染使用者目前選擇的那一張地圖
// (currentMapIdAtom) —— 沒選擇時(null)由後端回傳 primary map 當預設值。
const useMap = () => {
  const mapId = useAtomValue(currentMapIdAtom);
  return useQuery({
    queryKey: ["map", mapId],
    queryFn: () => getMap(mapId),
  });
};

export type MapType = z.infer<typeof schema>;

export default useMap;

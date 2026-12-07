import { z } from "zod";

export const locationSchema = z.object({
  id: z.string(),
  locationId: z.string(),
  x: z.number(),
  y: z.number(),
  offset_x: z.number(),
  offset_y: z.number(),
  canRotate: z.boolean(),
  rotate: z.number(),
  areaType: z.string(),
  ip: z.string().nullish(),
  // 等待點: 屬於哪個作業區、排第幾個; 不是等待點時 wait_area_id 是 null
  wait_area_id: z.string().nullish(),
  wait_order: z.number().optional(),
  is_mir_waiting_point: z.boolean().nullish(),
  // 待命區: 載著貨的車可不可以停進來
  standby_accept_cargo: z.boolean().optional(),
});

export const roadSchema = z.object({
  id: z.string(),
  roadId: z.string(),
  roadType: z.enum(["oneWayRoad", "twoWayRoad"]),
  spot1Id: z.string(),
  spot2Id: z.string(),
  x1: z.number(),
  y1: z.number(),
  disabled: z.boolean(),
  priority: z.number(),
  limit: z.boolean(),
  x2: z.number(),
  y2: z.number(),
  // "*" 代表任何角度, 否則是角度清單
  validYawList: z.union([z.literal("*"), z.array(z.number().min(0).max(360))]),
  tolerance: z.number().optional(),
  cost: z.number().optional(),
  inflationRadius: z.number().optional(),
});

export const zoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  backgroundColor: z.string(),
  category: z.array(z.string()),
  layer: z.string(),
  lidar_front: z.boolean(),
  lidar_back: z.boolean(),
  disabled: z.boolean().optional(),
  tagSetting: z
    .object({
      speed_limit: z.number().nullish(),
      hight_limit: z.number().nullish(),
      forbidden_car: z.array(z.string().optional()).optional(),
      limitNum: z.number().nullish(),
      view_available: z.number().nullish(),
      elevator_id: z.string().nullish(),
      splice_id: z.string().nullish(),
    })
    .prefault({}),
  startPoint: z.object({
    startX: z.number(),
    startY: z.number(),
  }),
  endPoint: z.object({
    endX: z.number(),
    endY: z.number(),
  }),
});

/** 地圖標註: 畫在地圖上給人看的文字 / 框線, 座標是地圖座標 (公尺) */
export const annotationSchema = z.object({
  id: z.string(),
  kind: z.enum(["text", "rect"]),
  text: z.string(),
  x: z.number(),
  y: z.number(),
  x2: z.number().nullable(),
  y2: z.number().nullable(),
  fontSize: z.number(),
  color: z.string(),
  backgroundColor: z.string(),
  borderColor: z.string(),
  fillColor: z.string(),
  borderWidth: z.number(),
  // 舊版後端沒有這個欄位
  rotation: z.number().optional().default(0),
  rev: z.string(),
});

/**
 * 自動鏡頭要看哪裡、離多遠: 框住給的位置 (車、要去的點位)。
 * 一直貼著車調整的話畫面會晃個不停, 所以框好之後先不動, 等有車快跑出去、或車聚得很近 (可以拉近很多) 才重新框。
 */

import type { Bounds } from "../Scene3D";

export type Point = { x: number; y: number };
export type Frame = { x: number; y: number; distance: number };

/** 框的時候四周留多少 (公尺): 車身加上車上方的標籤 */
const MARGIN = 3.5;
/** 重新框的時候多留一點, 車再走一段也不用馬上又移動 */
const SLACK = 1.2;
/** 最近離多近 (公尺): 只有一台車、或兩台車貼在一起時 */
const MIN_DISTANCE = 15;
/** 需要的距離小於現在的這個比例, 才值得拉近 */
const CLOSER = 0.55;

/** 看得到多寬 (公尺) -> 鏡頭離多遠; 同 Scene3D 的 reset: 視角 45 度、斜著看再退 1.3 倍 */
const DISTANCE_PER_METER = (1 / (2 * Math.tan((45 * Math.PI) / 360))) * 1.3;

const boxOf = (points: readonly Point[]) => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
};

/** 點位佔的範圍, 只算在底圖裡面的 (手誤跑到很遠的點位不算); 底圖裡一個點位都沒有就是整張底圖 */
export const pointsBounds = (points: readonly Point[], image: Bounds | null): Bounds | null => {
  if (!image) return null;
  const inside = points.filter((p) => p.x >= image.minX && p.x <= image.maxX && p.y >= image.minY && p.y <= image.maxY);
  if (!inside.length) return image;
  const { x, y, w, h } = boxOf(inside);
  return { minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2 };
};

export class AutoFrame {
  private goal: Frame | null = null;
  private key = "";

  /** 下一次重新框 (換了查詢範圍、從別種鏡頭切回來) */
  reset() {
    this.goal = null;
  }

  /** key: 框的是哪幾台車, 換了就重新框; aspect: 畫面寬 / 高 */
  next(points: readonly Point[], key: string, aspect: number): Frame | null {
    if (!points.length) return this.goal;
    const box = boxOf(points);
    // 看得到的高度要多少才放得下: 太寬就換算成高度
    const need = Math.max(box.h + MARGIN * 2, (box.w + MARGIN * 2) / Math.max(aspect, 0.2));
    const g = this.goal;
    if (g && key === this.key) {
      const visible = g.distance / DISTANCE_PER_METER;
      const inside =
        Math.abs(box.x - g.x) + box.w / 2 + MARGIN / 2 <= (visible * aspect) / 2 && Math.abs(box.y - g.y) + box.h / 2 + MARGIN / 2 <= visible / 2;
      const closer = Math.max(MIN_DISTANCE, need * SLACK * DISTANCE_PER_METER) < g.distance * CLOSER;
      if (inside && !closer) return g;
    }
    this.key = key;
    this.goal = { x: box.x, y: box.y, distance: Math.max(MIN_DISTANCE, need * SLACK * DISTANCE_PER_METER) };
    return this.goal;
  }
}

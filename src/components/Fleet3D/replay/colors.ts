import type { TimelineEventKind } from "@/api/useTrackArchive";

/** 事件標記的顏色 (時間軸、事件清單、畫面左上角一致) */
export const EVENT_COLOR: Record<TimelineEventKind, string> = {
  alarm: "#f5222d",
  warning: "#fa8c16",
  estop: "#eb2f96",
  disconnect: "#722ed1",
  localization: "#1677ff",
  roam: "#13c2c2",
  load: "#52c41a",
  offload: "#a0d911",
};

/** 互相等待 (死結); 單純等待用 WAIT_COLOR (橘) */
export const MUTUAL_COLOR = "#cf1322";

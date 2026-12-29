import { keepPreviousData, useQuery } from "@tanstack/react-query";
import client from "./axiosClient";

/**
 * 車輛位置的長期紀錄 (後端 TrackArchive): 給車隊回放和熱度圖用。保留 7 天, 一次最長 6 小時。
 * 時間都是毫秒 (epoch)。
 */

/** [時間, x, y, yaw (度)] */
export type TrackSample = [number, number, number, number];

export type TrackVehicle = {
  amrId: string;
  /** 實車 (SW15 實車的座標要另外轉); 後端查不到是 null */
  isReal: boolean | null;
  samples: TrackSample[];
  /** 有沒有載貨, 只記變的時候: [時間, 0 / 1] */
  cargo: [number, number][];
};

export type TrackReplayData = { from: number; to: number; vehicles: TrackVehicle[] };

export type HeatCell = {
  ix: number;
  iy: number;
  /** 車待在這格的秒數 (所有車加總) */
  dwell: number;
  /** 車開進這格的次數 */
  passes: number;
  /** 以下是網路 / 定位品質 (後端 TrackArchive), 這格沒資料就沒有 */
  netCount?: number;
  /** 心跳來回 ms 的平均 / 最大 */
  latency?: number;
  latencyMax?: number;
  /** WiFi 訊號 dBm 的平均 / 最弱 (車上 amr-core 有回報才有) */
  wifiCount?: number;
  wifi?: number;
  wifiMin?: number;
  /** 斷線、定位失準、換 AP 的次數 */
  disconnect?: number;
  localization?: number;
  roam?: number;
};

export type TrackHeatData = { from: number; to: number; cell: number; vehicleCount: number; cells: HeatCell[] };

export type TrackRange = { from: number; to: number };

export const useTrackReplay = (range: TrackRange | null) =>
  useQuery({
    queryKey: ["track-replay", range?.from, range?.to],
    enabled: !!range,
    queryFn: async () => {
      const data = (await client.get<TrackReplayData>("api/amr/track-replay", { params: range })).data;
      // 後端沒有這支 API (舊版、或網址被轉到別處回一頁 HTML) 時不是預期的格式, 當成載入失敗, 不要讓頁面白掉
      if (!Array.isArray(data?.vehicles)) throw new Error("unexpected track-replay response");
      return data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

export const useTrackHeat = (range: TrackRange | null, cell: number) =>
  useQuery({
    queryKey: ["track-heat", range?.from, range?.to, cell],
    enabled: !!range,
    queryFn: async () => {
      const data = (await client.get<TrackHeatData>("api/amr/track-heat", { params: { ...range, cell } })).data;
      if (!Array.isArray(data?.cells)) throw new Error("unexpected track-heat response");
      return data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

/** 回放時間軸上的事件 (後端 /api/amr/track-events): 告警、警告、急停、斷線、定位失準、換 AP */
export type TimelineEventKind = "alarm" | "warning" | "estop" | "disconnect" | "localization" | "roam" | "load" | "offload";
export type TimelineEvent = { at: number; kind: TimelineEventKind; amrId: string; text: string; x?: number; y?: number; missionId?: string };
export type TimelineEventsData = { from: number; to: number; truncated: boolean; events: TimelineEvent[] };

export const useTrackEvents = (range: TrackRange | null) =>
  useQuery({
    queryKey: ["track-events", range?.from, range?.to],
    enabled: !!range,
    queryFn: async () => {
      const data = (await client.get<TimelineEventsData>("api/amr/track-events", { params: range })).data;
      if (!Array.isArray(data?.events)) throw new Error("unexpected track-events response");
      return data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    // 舊版後端沒有這支 API: 沒事件就好, 回放照常
    retry: false,
  });

/** 回放時每台車載著什麼貨、在跑哪個任務 (後端 /api/amr/track-carry, 從貨物紀錄和任務表拼出來) */
export type CarrySpan = { amrId: string; from: number; to: number | null; cargoId: string; label: string; missionId: string | null };
export type MissionSpan = {
  id: string;
  amrId: string;
  /** 開始跑的時間; 還沒開始跑就是建立時間 */
  from: number;
  to: number | null;
  startedAt: number | null;
  createdAt: number | null;
  assignedAt: number | null;
  name: string;
  fullName: string[];
  subName: string | null;
  status: number;
  order: number;
  info: string | null;
  message: string | null;
  cancelReason: number | null;
  dispatchReason: number | null;
};
/** 貨放在地圖點位上的一段時間 (to = null: 到查詢結束還在) */
export type StoredSpan = {
  cargoId: string;
  label: string;
  customId: string | null;
  typeName: string | null;
  metadata: unknown;
  kind: "STORAGE" | "STACK" | "CONVEYOR" | "ELEVATOR" | "PACKAGE";
  locationId: string;
  /** 貨架第幾層 (1 起算) */
  level: number | null;
  from: number;
  to: number | null;
  amrId: string | null;
  missionId: string | null;
};
export type TrackCarryData = { from: number; to: number; cargo: CarrySpan[]; missions: MissionSpan[]; stored?: StoredSpan[] };

export const useTrackCarry = (range: TrackRange | null) =>
  useQuery({
    queryKey: ["track-carry", range?.from, range?.to],
    enabled: !!range,
    queryFn: async () => {
      const data = (await client.get<TrackCarryData>("api/amr/track-carry", { params: range })).data;
      if (!Array.isArray(data?.cargo) || !Array.isArray(data?.missions)) throw new Error("unexpected track-carry response");
      return data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    // 舊版後端沒有這支 API: 沒有貨物 / 任務資訊就好, 回放照常
    retry: false,
  });

/** 申請路權被拒、還在等: 擋路的車 (by)、要去的點位 (loc)、原因 (why)、從什麼時候開始等 (since) */
export type TrafficWaitState = { by: string[]; loc: string; why: string; since: number };
export type VehicleTraffic = {
  /** 只記有變的; 沒在等是 null */
  waits: [number, TrafficWaitState | null][];
  /** [時間, 佔用的路, 佔用的點位]; 數字是 ids 裡的位置 */
  claims: [number, number[], number[]][];
  /** [時間, 車輛卡片上的狀態文字, 旗標 (1 = 暫停, 2 = 離線, 可以加起來)] */
  status: [number, string, number][];
};
/** 一次等待 (to = null: 到查詢結束還在等) */
export type WaitSpan = { amrId: string; blockers: string[]; locationId: string; reason: string; from: number; to: number | null };
/** 一次互相等待 (兩台對卡、三台以上繞一圈) */
export type CycleSpan = { amrIds: string[]; from: number; to: number | null };
export type TrackTrafficData = {
  from: number;
  to: number;
  ids: string[];
  vehicles: Record<string, VehicleTraffic>;
  spans: WaitSpan[];
  cycles: CycleSpan[];
  /** 從什麼時候開始有交管紀錄 (ms); 後端更新前存的回放只有位置, 都沒有就是 null */
  since: number | null;
  /** 這個時間以前的「在等誰」是從主 log 推回來的 (差一兩秒, 沒有佔用路線); null = 沒有用到 */
  waitsFromLogUntil: number | null;
};

/** 回放時的交管狀態 (後端 /api/amr/track-traffic): 每台車在等誰、佔著哪些路、狀態文字 */
export const useTrackTraffic = (range: TrackRange | null) =>
  useQuery({
    queryKey: ["track-traffic", range?.from, range?.to],
    enabled: !!range,
    queryFn: async () => {
      const data = (await client.get<TrackTrafficData>("api/amr/track-traffic", { params: range })).data;
      if (!data?.vehicles || !Array.isArray(data.spans) || !Array.isArray(data.cycles)) throw new Error("unexpected track-traffic response");
      return data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    // 舊版後端沒有這支 API: 看不到在等誰就好, 回放照常
    retry: false,
  });

import { Subscription } from "rxjs";
import { translate } from "@/i18n";
import { profiles$, type MissionDestination } from "@/sockets/useAMRInfo";
import { bboxes$ } from "@/sockets/useBBox";
import { claimedResource$ } from "@/sockets/useClaimedResources";
import { warningId$ } from "@/sockets/useWarning";
import { pointCloud$ } from "@/sockets/usePointCloud";
import { amrStatus$ } from "@/sockets/useMirStatus";
import { missionReports$, type MissionInfo } from "@/sockets/useMissions";
import { trafficWaits$, type TrafficWait } from "@/sockets/useTrafficWaits";

/**
 * 地圖上會一直動的資料 (車的位置、佔用的路線、點雲…)。
 *
 * 舊地圖是每台車十幾個 hook, 每個 socket 訊息進來各自 setState、各自重繪 DOM。
 * 這裡直接訂閱同一批 socket 串流, 收到就改這份資料, 再通知畫布「下一幀要重畫」;
 * 不經過 React state, 車再多、更新再頻繁也只有畫布在動。
 */

export type AmrLive = {
  pose: { x: number; y: number; yaw: number } | null;
  isOverdue: boolean;
  /** 工作暫停: 車回報的 warning 有 1003 交管暫停中 (socket 的 isTrafficPaused, 同 useIsPause) */
  isPause: boolean;
  hasCargo: boolean;
  /** 翻譯過的 rosStatus, 跟舊地圖的提示文字一樣 */
  status: string;
  /** 沒翻譯的 rosStatus (3D 檢視用它認出車子正在取放貨) */
  rawStatus: string;
  /** 牙叉目前高度 (mm); 這次訊息沒帶就沿用上一次, 從沒帶過是 null */
  forkHeight: number | null;
  destination: MissionDestination | null;
  /** 電量 (%)、充電中、速度 (m/s)、這一動做了多久 (ms): 3D 檢視跟車時的資訊卡用; 沒帶就沿用上一次 */
  battery: number | null;
  charging: boolean;
  speed: number | null;
  stepWaitMs: number | null;
};

/** 一筆告警 (car-error-info): 說明、處理方式 (告警清單的 info / debug) */
export type WarningMessage = { warningId: string; info: string; debug?: string };

export type LiveState = {
  amrs: Map<string, AmrLive>;
  bbox: Map<string, number[][]>;
  /** roadId -> 佔用的車 */
  claimedRoads: Map<string, string>;
  /** 有警告的車 */
  warnings: Set<string>;
  /** 每台車目前的告警 (3D 檢視照說明閃車上的部位, 資訊卡列出處理方式) */
  warningInfos: Map<string, WarningMessage[]>;
  pointCloud: Map<string, Float32Array>;
  /** MiR 目前用的地圖 */
  mirMapId: Map<string, string>;
  /** 這台車正在做的任務的 sub_name */
  activeSubName: Map<string, string>;
  /** 車目前任務的預計完成時間 (毫秒); 後端估得出來才有 */
  activeEta: Map<string, { finishAt: number; approx: boolean }>;
  /** 申請路權被拒、還在等的車 -> 在等誰 (traffic-waits) */
  waits: Map<string, TrafficWait>;
};

// mission socket 會把車子佇列裡的任務 (含已結束的) 一起送來, 規則同 useActiveMission
const ACTIVE_MISSION_STATUS = ["executing", "aborting", "assigned", "pending"];

const activeSubNames = (missions: MissionInfo[]) => {
  const best = new Map<string, MissionInfo>();
  for (const m of missions) {
    if (!m.amrId) continue;
    const rank = ACTIVE_MISSION_STATUS.indexOf(m.missionStatus);
    if (rank === -1) continue;
    const cur = best.get(m.amrId);
    if (!cur) {
      best.set(m.amrId, m);
      continue;
    }
    const curRank = ACTIVE_MISSION_STATUS.indexOf(cur.missionStatus);
    if (rank < curRank || (rank === curRank && m.order < cur.order)) {
      best.set(m.amrId, m);
    }
  }
  const out = new Map<string, string>();
  const eta = new Map<string, { finishAt: number; approx: boolean }>();
  best.forEach((m, amrId) => {
    if (m.sub_name) out.set(amrId, m.sub_name);
    if (m.etaFinishAt) eta.set(amrId, { finishAt: m.etaFinishAt, approx: !!m.etaApprox });
  });
  return { subNames: out, eta };
};

export type LiveStore = {
  state: LiveState;
  /** 資料變了就呼叫; 回傳取消訂閱 */
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
};

export const createLiveStore = (): LiveStore => {
  const state: LiveState = {
    amrs: new Map(),
    bbox: new Map(),
    claimedRoads: new Map(),
    warnings: new Set(),
    warningInfos: new Map(),
    pointCloud: new Map(),
    mirMapId: new Map(),
    activeSubName: new Map(),
    activeEta: new Map(),
    waits: new Map(),
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const subs = new Subscription();

  subs.add(
    profiles$.subscribe((infos) => {
      for (const info of infos) {
        const prev = state.amrs.get(info.amrId);
        const p = info.pose;
        const pose =
          p && p.x !== undefined
            ? {
                x: Number((p.x || 0).toFixed(2)),
                y: Number((p.y || 0).toFixed(2)),
                yaw: Number((p.yaw || 0).toFixed(2)),
              }
            : (prev?.pose ?? null);
        const rosStatus = info.rosStatus;
        state.amrs.set(info.amrId, {
          pose,
          isOverdue: info.isOverdue || false,
          // 看車回報的 1003 (isTrafficPaused), 不是送出去的暫停指令 (isPause); 沒送的訊息不改它 (同 useIsPause)
          isPause: info.isTrafficPaused ?? prev?.isPause ?? false,
          hasCargo: info.hasCargo || false,
          status: rosStatus ? `${translate("normal", String(rosStatus))}` : "",
          rawStatus: rosStatus ? String(rosStatus) : "",
          forkHeight: info.IO?.fork?.current_height ?? prev?.forkHeight ?? null,
          destination: (info.destination as MissionDestination | null) ?? null,
          battery: info.IO?.battery_info?.battery ?? prev?.battery ?? null,
          charging: info.IO?.battery_info?.charging ?? prev?.charging ?? false,
          speed: info.IO?.linear_x ?? prev?.speed ?? null,
          stepWaitMs: info.stepWaitMs !== undefined ? info.stepWaitMs : (prev?.stepWaitMs ?? null),
        });
      }
      notify();
    }),
  );

  subs.add(
    bboxes$.subscribe((list) => {
      for (const item of list) {
        if (item) state.bbox.set(item.amrId, item.bbox);
      }
      notify();
    }),
  );

  subs.add(
    claimedResource$.subscribe(({ roads }) => {
      state.claimedRoads = new Map(roads.map(({ roadId, amrId }) => [roadId, amrId]));
      notify();
    }),
  );

  subs.add(
    warningId$.subscribe((infos) => {
      // 跟 useWarningId 一樣: 空陣列不清掉上一次的警告
      if (!infos.length) return;
      const active = infos.filter((i) => i && i.message.length > 0).map((i) => i!);
      state.warnings = new Set(active.map((i) => i.amrId));
      state.warningInfos = new Map(active.map((i) => [i.amrId, i.message]));
      notify();
    }),
  );

  subs.add(
    pointCloud$.subscribe((msg) => {
      state.pointCloud.set(msg.amrId, new Float32Array(msg.points));
      notify();
    }),
  );

  subs.add(
    amrStatus$.subscribe((s) => {
      state.mirMapId.set(s.amrId, s.active_map_id);
      notify();
    }),
  );

  subs.add(
    missionReports$.subscribe(({ missions }) => {
      const active = activeSubNames(missions as MissionInfo[]);
      state.activeSubName = active.subNames;
      state.activeEta = active.eta;
      notify();
    }),
  );

  // 沒變化時後端也每 2 秒送一次, 一樣就不用通知
  let waitsKey = "";
  subs.add(
    trafficWaits$.subscribe((list) => {
      const key = JSON.stringify(list);
      if (key === waitsKey) return;
      waitsKey = key;
      state.waits = new Map(list.map((w) => [w.amrId, w]));
      notify();
    }),
  );

  return {
    state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose: () => {
      subs.unsubscribe();
      listeners.clear();
    },
  };
};

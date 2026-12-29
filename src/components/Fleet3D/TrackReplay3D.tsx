import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Button, Descriptions, Empty, Modal, Popover, Select, Slider, Tag, message } from "antd";
import { CaretRightOutlined, ExportOutlined, PauseOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import styled from "styled-components";
import useMap from "@/api/useMap";
import useAMRsample from "@/api/useAMRsample";
import type { StoredSpan, TrackCarryData, TimelineEvent, TrackHeatData, TrackReplayData, TrackTrafficData, TrackVehicle } from "@/api/useTrackArchive";
import { buildMapImageMatrix, getMapCanvas, mapImageModeAtom, resolveColors, themeAtom } from "@/theme";
import { WAIT_COLOR, amrColor } from "@/components/CanvasMap/draw";
import { isPointAreaType } from "@/utils/map/areaTypes";
import { mq } from "@/styles/responsive";
import MissionTable, { MissionTableReplay } from "@/pages/Main/Mission_Card/components/MissionTable";
import type { MissionInfo } from "@/sockets/useMissions";
import MissionDetailModal from "@/components/MissionDetail/MissionDetailModal";
import Devices3D, { CargoHistory } from "./Devices3D";
import { devicePlacements } from "./devicePlacement";
import type { CargoPanelTarget } from "@/components/CargoPanel/state";
import Scene3D, { Bounds, CameraApi, ModelBoundary } from "./Scene3D";
import MapGround from "./MapGround";
import { Dot, Dots3D, Roads3D, Segment } from "./MapLayers3D";
import Vehicle3D from "./Vehicle3D";
import VehicleLabel from "./VehicleLabel";
import HeatLayer3D from "./HeatLayer3D";
import { HeatMetric } from "./heatColors";
import { VehicleFrame } from "./frame";
import { CARRY_LIFT } from "./forkliftRig";
import { FORKLIFT_MODEL, vehicleModelFor } from "./vehicleModels";
import { incidentLoadedAt, incidentPoseAt } from "./incidentTimeline";
import { waitedText } from "./WaitArrows3D";
import { AutoFrame, Point, pointsBounds } from "./replay/autoFrame";
import CameraBar, { ReplayCamera } from "./replay/CameraBar";
import { EVENT_COLOR, MUTUAL_COLOR } from "./replay/colors";
import ExportDialog from "./replay/ExportDialog";
import { ExportJob } from "./replay/exportJob";
import FilmingBar from "./replay/FilmingBar";
import ReplayInfo from "./replay/ReplayInfo";
import ReplayTraffic3D from "./replay/ReplayTraffic3D";
import { WaitMark, claimsAt, focusAt, statusAt, waitMarks, waitsAt } from "./replay/trafficAt";
import { useReplayClock } from "./replay/useReplayClock";
import { useReplayExport } from "./replay/useReplayExport";

/**
 * 車隊回放 / 熱度圖 (3D): 後端 TrackArchive 存的各台車位置。
 * 回放: 時間軸從查詢範圍的開頭到結尾, 播放速度可以很快 (一小時的紀錄用 60 倍看一分鐘);
 * 熱度圖: 把範圍內車待過、開過的地方畫成色塊。地圖 (底圖、路線、點位) 用現在的。
 * 播的時候時間放在 ref 裡, 車每一幀自己讀, 不用每一幀重畫 React; 時間軸一秒更新十次 (useReplayClock)。
 * 交管狀態 (誰在等誰、佔著哪些路)、鏡頭、匯出在 replay/ 底下。
 */

/** 後端 MissionStatus 數字 -> 任務表用的狀態代號 */
const MISSION_STATUS_KEY = ["pending", "assigned", "executing", "completed", "aborting", "canceled", "waiting"];

const SPEEDS = [1, 5, 15, 60, 300];
/** 最後一筆位置之後多久沒資料就當作車不在了 (ms): 後端每分鐘至少補一筆, 兩分鐘沒有就是離線 */
const GONE_MS = 130_000;

const Root = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  /* 手機: 任務放在畫面下面, 不然兩邊都太窄; 平板以上放右邊 */
  > .top {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    gap: 8px;
  }
  > .top > .missions {
    flex: 0 0 30%;
    overflow: auto;
    border-top: 1px solid var(--c-border);
    background: var(--c-bg-subtle);
    .replay-active-row > td {
      background: var(--c-primary-soft, rgba(22, 119, 255, 0.12)) !important;
    }
  }
  .top > .scene {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
  }
  .scene > .stage {
    position: absolute;
    inset: 0;
  }
  .scene > .camera {
    position: absolute;
    right: 10px;
    top: 10px;
    z-index: 5;
    padding: 4px;
    border-radius: 8px;
    background: var(--c-bg);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  }
  /* 錄影時整個視窗只留畫面, 大小固定 (影片不受視窗大小影響), 用縮放塞進視窗 */
  .top > .scene.filming {
    position: fixed;
    inset: 0;
    z-index: 1100;
    background: #0b0d10;
  }
  .scene.filming > .stage {
    inset: auto;
    left: 50%;
    top: calc(50% + 28px);
    overflow: hidden;
  }
  > .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    padding: 6px 4px 0;
    font-size: 12px;
    color: var(--c-text-secondary);

    .ant-slider {
      flex: 1 1 auto;
      margin: 6px 8px 14px;
    }
    .time {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      color: var(--c-text);
    }
    .track {
      position: relative;
      flex: 1 1 240px;
      min-width: 0;
      .ant-slider {
        margin: 12px 8px 14px;
      }
    }
    /* 時間軸上的事件標記: 浮在滑桿上方, 點一下跳到那個時間 */
    .ticks {
      position: absolute;
      left: 8px;
      right: 8px;
      top: 0;
      height: 10px;
      pointer-events: none;
    }
    .tick {
      position: absolute;
      top: 0;
      width: 4px;
      height: 10px;
      margin-left: -2px;
      border: 0;
      padding: 0;
      border-radius: 2px;
      cursor: pointer;
      pointer-events: auto;
      opacity: 0.9;
    }
    .tick:hover {
      opacity: 1;
      transform: scaleX(1.8);
    }
    /* 等待的時段: 滑桿下面一條, 橘 = 在等, 紅 = 互相等待; 點一下跳過去 */
    .waits {
      position: absolute;
      left: 8px;
      right: 8px;
      bottom: 1px;
      height: 7px;
      pointer-events: none;
    }
    .wait {
      position: absolute;
      top: 0;
      min-width: 4px;
      height: 7px;
      border: 0;
      padding: 0;
      border-radius: 2px;
      cursor: pointer;
      pointer-events: auto;
    }
    .wait:hover {
      filter: brightness(1.25);
    }
  }
  > .note {
    padding: 2px 4px 0;
    font-size: 12px;
    color: var(--c-text-secondary);
  }
  > .focus {
    padding: 2px 4px 0;
    font-size: 12px;
  }

  ${mq.pad} {
    > .top {
      flex-direction: row;
    }
    > .top > .missions {
      flex: 0 0 min(34%, 460px);
      border-top: 0;
      border-left: 1px solid var(--c-border);
    }
  }
`;

const EventList = styled.div`
  width: 340px;
  max-height: 320px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  button {
    display: flex;
    gap: 8px;
    align-items: baseline;
    text-align: left;
    border: 0;
    background: transparent;
    padding: 4px 6px;
    border-radius: 4px;
    cursor: pointer;
    color: var(--c-text);
    font-size: 12px;
  }
  button:hover {
    background: var(--c-bg-muted, rgba(128, 128, 128, 0.15));
  }
  .at {
    font-variant-numeric: tabular-nums;
    color: var(--c-text-secondary);
    white-space: nowrap;
  }
`;

/** 跳到事件前幾毫秒 (先看到事情發生前一點點) */
const EVENT_LEAD_MS = 5000;
/** 左上角「剛發生的事件」: 至少留這麼久 (回放的時間), 播得快時留到看得清楚 (實際的時間) */
const RECENT_EVENT_MS = 20_000;
const RECENT_SHOWN_MS = 3000;
/** 自動鏡頭: 播起來不到這麼久 (實際的時間) 的等待不拉近, 不然畫面一直跳 */
const FOCUS_SHOWN_MS = 2500;
/** 跟車時離車多遠 (公尺); 使用者自己縮放後就照他的 */
const FOLLOW_DISTANCE = 16;
/** 走不到這麼遠 (公尺) 的車當作整段都停著, 自動鏡頭不用管它 */
const MOVED_M = 1;
/** 錄影時畫面的大小 (CSS px, 影片是 16:9); 標籤的字大小照這個比例進影片 */
const STAGE_W = 1120;
const STAGE_H = 630;

/** 內容沒變就回同一個物件: 時間每 0.1 秒更新一次, 交管狀態很少變, 不用每次重畫 */
const useStable = <T,>(value: T): T => {
  const ref = useRef(value);
  if (ref.current !== value && JSON.stringify(ref.current) !== JSON.stringify(value)) ref.current = value;
  return ref.current;
};

/** 錄影: 3D 每畫完一幀 (Scene3D 在 priority 1 畫) 就交出去 */
const VideoFrames: FC<{ onFrame: (gl: HTMLCanvasElement) => void }> = ({ onFrame }) => {
  useFrame(({ gl }) => onFrame(gl.domElement), 2);
  return null;
};

type Props = {
  mode: "replay" | "heat";
  replay: TrackReplayData | null;
  heat: TrackHeatData | null;
  metric: HeatMetric;
  /** 時間軸事件 (告警、急停、斷線 ...); 沒有就不畫 */
  events?: TimelineEvent[];
  eventsTruncated?: boolean;
  /** 每台車載的貨和跑的任務 (標籤上顯示); 沒有就不顯示 */
  carry?: TrackCarryData | null;
  /** 誰在等誰、佔著哪些路、狀態文字; 還沒讀到是 null */
  traffic?: TrackTrafficData | null;
  /** 後端還沒更新, 沒有交管狀態 */
  trafficMissing?: boolean;
  /** 從任務跳過來時要標出的車: 其他車變淡 */
  focusAmr?: string | null;
  onClearFocus?: () => void;
};

const TrackReplay3D: FC<Props> = ({
  mode,
  replay,
  heat,
  metric,
  events = [],
  eventsTruncated = false,
  carry = null,
  traffic = null,
  trafficMissing = false,
  focusAmr = null,
  onClearFocus,
}) => {
  const { t } = useTranslation();
  const { data: map } = useMap();
  const { data: robotTypes } = useAMRsample();
  const theme = useAtomValue(themeAtom);
  const mapImageMode = useAtomValue(mapImageModeAtom);
  const colors = useMemo(() => resolveColors(theme, mapImageMode), [theme, mapImageMode]);
  const recolor = useMemo(() => buildMapImageMatrix(getMapCanvas(theme, mapImageMode)), [theme, mapImageMode]);
  const cameraRef = useRef<CameraApi | null>(null);

  const duration = replay ? Math.max(0, replay.to - replay.from) : 0;
  const redraw = useCallback(() => cameraRef.current?.invalidate(), []);
  const clock = useReplayClock(duration, redraw);
  const { timeRef, time, playing, speed, setSpeed, seek, play, pause } = clock;
  /** 播到幾點 (絕對時間) */
  const at = (replay?.from ?? 0) + time;

  // 換了查詢範圍: 回到開頭
  useEffect(() => {
    seek(0);
    pause();
  }, [replay?.from, replay?.to, seek, pause]);
  // 切到熱度圖: 看整張地圖
  useEffect(() => {
    if (mode === "heat") {
      pause();
      cameraRef.current?.reset();
    }
  }, [mode, pause]);

  // 時間換成相對查詢開頭 (數字小, 插值不會失準)
  const vehicles = useMemo(() => {
    const from = replay?.from ?? 0;
    return new Map(
      (replay?.vehicles ?? []).map((v): [string, TrackVehicle] => [
        v.amrId,
        {
          ...v,
          samples: v.samples.map(([at, x, y, yaw]) => [at - from, x, y, yaw]),
          cargo: v.cargo.map(([at, on]) => [at - from, on]),
        },
      ]),
    );
  }, [replay]);
  const amrIds = useMemo(() => [...vehicles.keys()], [vehicles]);
  const amrIdSet = useMemo(() => new Set(amrIds), [amrIds]);
  /** 這一刻 (播放中每一幀都不一樣) 這台車在哪; 還沒出現、離線就是 null */
  const poseOf = useCallback(
    (amrId: string) => {
      const v = vehicles.get(amrId);
      return v ? incidentPoseAt(v, timeRef.current, GONE_MS) : null;
    },
    [vehicles, timeRef],
  );

  // 交管狀態: 誰在等誰、佔著哪些路
  const waits = useStable(useMemo(() => (traffic && mode === "replay" ? waitsAt(traffic, at).filter((w) => amrIdSet.has(w.amrId)) : []), [traffic, mode, at, amrIdSet]));
  const claims = useStable(useMemo(() => (traffic && mode === "replay" ? claimsAt(traffic, at).filter((c) => amrIdSet.has(c.amrId)) : []), [traffic, mode, at, amrIdSet]));
  const marks = useMemo(() => (traffic ? waitMarks(traffic, (id) => amrIdSet.has(id)) : []), [traffic, amrIdSet]);
  const recentEvents = useStable(
    useMemo(() => {
      const since = at - Math.max(RECENT_EVENT_MS, RECENT_SHOWN_MS * speed);
      const recent = events.filter((e) => e.at <= at && e.at > since);
      // 同一台車同一件事短時間內會連續好幾筆 (例如急停), 留最後一筆
      return recent.filter((e, i) => !recent.some((x, j) => j > i && x.amrId === e.amrId && x.text === e.text));
    }, [events, at, speed]),
  );
  const locations = useMemo(() => new Map((map?.locations ?? []).map((l): [string, Point] => [l.locationId.toString(), { x: l.x, y: l.y }])), [map]);

  // 鏡頭
  const [camera, setCameraState] = useState<ReplayCamera>(() => (focusAmr ? { kind: "follow", amrId: focusAmr, drive: false } : { kind: "auto" }));
  /** 換鏡頭的當下就要算數: React 重畫完之前還會多畫一兩幀, 自動 / 跟車會把剛擺好的鏡頭又拉走一點 */
  const cameraKind = useRef(camera.kind);
  const setCamera = useCallback((next: ReplayCamera) => {
    cameraKind.current = next.kind;
    setCameraState(next);
  }, []);
  const stageRef = useRef<HTMLDivElement>(null);
  const autoFrame = useMemo(() => new AutoFrame(), []);
  const autoOn = mode === "replay" && camera.kind === "auto";
  useEffect(() => {
    autoFrame.reset();
    if (autoOn) redraw();
  }, [autoFrame, autoOn, vehicles, redraw]);
  /** 這段時間有在走的車; 都停著就全部 */
  const movingIds = useMemo(() => {
    const moved = [...vehicles.values()].filter(({ samples }) => {
      const first = samples[0];
      return first && samples.some((s) => Math.hypot(s[1] - first[1], s[2] - first[2]) > MOVED_M);
    });
    return (moved.length ? moved : [...vehicles.values()]).map((v) => v.amrId);
  }, [vehicles]);
  const frame = useCallback(() => {
    const el = stageRef.current;
    if (!el?.offsetHeight || cameraKind.current !== "auto") return null;
    const focus = focusAt(marks, (replay?.from ?? 0) + timeRef.current, FOCUS_SHOWN_MS * speed)?.filter((id) => poseOf(id));
    const ids = focus?.length ? focus : movingIds;
    return autoFrame.next(
      ids.flatMap((id) => poseOf(id) ?? []),
      focus?.length ? ids.join() : "",
      el.offsetWidth / el.offsetHeight,
    );
  }, [marks, replay, timeRef, speed, poseOf, movingIds, autoFrame]);
  const followed = mode === "replay" && camera.kind === "follow" ? camera.amrId : null;
  /** 跟車時使用者自己縮放過; 換一台車就重來 */
  const zoomed = useRef(false);
  useEffect(() => {
    zoomed.current = false;
  }, [followed]);
  const follow = useMemo(() => {
    if (!followed) return null;
    return () => {
      const p = cameraKind.current === "follow" ? poseOf(followed) : null;
      return p && { x: p.x, y: p.y, yaw: (p.yaw * Math.PI) / 180, distance: zoomed.current ? undefined : FOLLOW_DISTANCE };
    };
  }, [followed, poseOf]);
  /** 自動時使用者自己拖曳、縮放: 改成自己拉 (不然會被拉回去) */
  const takeOver = useCallback(() => {
    if (cameraKind.current === "auto") setCamera({ kind: "free" });
  }, [setCamera]);
  const onZoom = useCallback(() => {
    zoomed.current = true;
    takeOver();
  }, [takeOver]);
  const pressedAt = useRef<Point | null>(null);
  /** 鏡頭飛到某個地方看; 跟車時不飛 (會被拉回車上) */
  const lookAt = (p: Point) => {
    if (camera.kind === "follow") return;
    setCamera({ kind: "free" });
    cameraRef.current?.flyTo(p.x, p.y, 12);
  };
  /** 佔的點位要寫編號的車: 在等的、擋路的、跟著的 (全部都寫會太擠) */
  const named = useMemo(() => new Set([...waits.flatMap((w) => [w.amrId, ...w.blockers]), ...(followed ? [followed] : [])]), [waits, followed]);

  // 匯出
  const [exportOpen, setExportOpen] = useState(false);
  const { phase, start, stop, cancel, onFrame } = useReplayExport({ origin: replay?.from ?? 0, clock, stageRef, background: theme.colors.bgMuted });
  const filming = phase?.kind === "filming" ? phase.job : null;
  const [stageScale, setStageScale] = useState(1);
  useEffect(() => {
    if (!filming) return;
    const fit = () => setStageScale(Math.min((window.innerWidth - 24) / STAGE_W, (window.innerHeight - 90) / STAGE_H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [filming]);

  /** 這一刻這台車的標籤: 狀態、在跑的任務、載的貨 */
  const labelOf = (amrId: string) => {
    const status = traffic && statusAt(traffic, amrId, at);
    // 狀態文字後半是給車輛卡片看的細節 (「…, 等待車輛回報到達」), 標籤放前半就夠
    const text = status?.offline ? t("fleet_replay.label_offline") : status?.text === "Standby" ? "" : (status?.text.split(/[,，]/)[0] ?? "");
    return { paused: !!status?.paused, lines: [...(text ? [text] : []), ...carryLines(amrId)] };
  };

  /** 這一刻這台車在跑的任務、載的貨 */
  const carryLines = (amrId: string): string[] => {
    if (!carry || !replay) return [];
    const lines: string[] = [];
    const mission = carry.missions.filter((m) => m.amrId === amrId && m.startedAt !== null && m.from <= at && (m.to === null || m.to >= at)).pop();
    if (mission) lines.push(t("fleet_replay.label_mission", { name: mission.name }));
    const cargo = carry.cargo.filter((c) => c.amrId === amrId && c.from <= at && (c.to === null || c.to >= at));
    if (cargo.length) lines.push(t("fleet_replay.label_cargo", { name: cargo.map((c) => c.label).join(", ") }));
    return lines;
  };

  /** 這一刻放在各個點位上的貨 (點位的設備畫面、點擊後的貨物資訊都用這份) */
  const activeStored = useMemo(() => {
    if (!carry?.stored || !replay) return [];
    return carry.stored.filter((s) => s.from <= at && (s.to === null || s.to >= at));
  }, [carry, replay, at]);
  // 在點位上的貨沒變就不重畫設備 (時間每 0.1 秒更新一次, 貨很少變)
  const storedKey = activeStored.map((s) => `${s.cargoId}@${s.kind}:${s.locationId}:${s.level ?? ""}`).join("|");
  const [missionId, setMissionId] = useState<string | null>(null);
  const [picked, setPicked] = useState<CargoPanelTarget | null>(null);
  const matches = useCallback(
    (s: StoredSpan, type: CargoPanelTarget["type"], locationId: string, level?: number) =>
      s.kind === type && s.locationId === locationId && (level === undefined || s.level === null || s.level === level + 1),
    [],
  );
  const history = useMemo<CargoHistory | undefined>(
    () =>
      carry?.stored
        ? {
            entriesAt: (type, locationId, level) => activeStored.filter((s) => matches(s, type, locationId, level)),
            onPick: setPicked,
          }
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [!!carry?.stored, storedKey],
  );
  const pickedCargo = picked ? activeStored.filter((s) => matches(s, picked.type, picked.locationId, picked.level)) : [];
  const placements = useMemo(() => (map ? devicePlacements(map.locations, map.roads ?? []) : []), [map]);

  /** 回放這段時間的任務, 整理成首頁任務表的格式 */
  const panelMissions = useMemo<MissionInfo[]>(
    () =>
      (carry?.missions ?? []).map((m) => ({
        missionId: m.id,
        amrId: m.amrId,
        full_name: m.fullName,
        sub_name: m.subName ?? "",
        category: [],
        missionType: "custom",
        missionStatus: MISSION_STATUS_KEY[m.status] ?? "pending",
        status: m.status,
        createdAt: m.createdAt ? new Date(m.createdAt) : undefined,
        assignedAt: m.assignedAt ? new Date(m.assignedAt) : undefined,
        startedAt: m.startedAt ? new Date(m.startedAt) : undefined,
        completedAt: m.to ? new Date(m.to) : undefined,
        info: m.info,
        message: m.message,
        dispatchReason: m.dispatchReason,
        order: m.order,
      })) as MissionInfo[],
    [carry],
  );
  const activeIds = useMemo(() => {
    const out = new Set<string>();
    if (!carry || !replay) return out;
    for (const m of carry.missions) if (m.startedAt !== null && m.from <= at && (m.to === null || m.to >= at)) out.add(m.id);
    return out;
  }, [carry, replay, at]);
  const tableReplay = useMemo<MissionTableReplay>(
    () => ({
      missions: panelMissions,
      activeIds,
      onDetail: setMissionId,
      onRowClick: (m) => {
        const span = carry?.missions.find((x) => x.id === m.missionId);
        if (!span || !replay) return;
        seek(Math.max(0, Math.min(duration, span.from - replay.from - EVENT_LEAD_MS)));
        const pose = m.amrId && vehicles.get(m.amrId) ? incidentPoseAt(vehicles.get(m.amrId)!, span.from - replay.from, GONE_MS) : null;
        if (pose) lookAt(pose);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [panelMissions, activeIds, carry, replay, vehicles, duration, camera.kind],
  );

  /** 點車: 開那一刻這台車在跑的任務詳情 (錄影時不開, 會擋在錄影畫面後面) */
  const openMissionOf = (amrId: string) => {
    if (!carry || !replay || filming) return;
    const now = replay.from + timeRef.current;
    const m = carry.missions.filter((x) => x.amrId === amrId && x.startedAt !== null && x.from <= now && (x.to === null || x.to >= now)).pop();
    if (m) setMissionId(m.id);
    else void message.info(t("fleet_replay.no_mission_now", { id: amrId }));
  };

  const source = useCallback(
    (id: string, out: VehicleFrame) => {
      const v = vehicles.get(id);
      const now = timeRef.current;
      const p = v && incidentPoseAt(v, now, GONE_MS);
      if (!v || !p) return false;
      out.x = p.x;
      out.y = p.y;
      out.yaw = (p.yaw * Math.PI) / 180;
      out.loaded = incidentLoadedAt(v, now);
      out.lift = out.loaded ? CARRY_LIFT : 0;
      out.ring = amrColor(id);
      out.dim = !!focusAmr && id !== focusAmr;
      out.alert = 0;
      return true;
    },
    [vehicles, focusAmr, timeRef],
  );

  /** 跳到事件發生前幾秒, 鏡頭移到出事的地方 (事件沒有座標就用那台車那時候的位置) */
  const jumpTo = (e: TimelineEvent) => {
    if (!replay) return;
    const rel = e.at - replay.from;
    seek(Math.max(0, Math.min(duration, rel - EVENT_LEAD_MS)));
    const car = vehicles.get(e.amrId);
    const pose = e.x !== undefined && e.y !== undefined ? { x: e.x, y: e.y } : car ? incidentPoseAt(car, rel, GONE_MS) : null;
    if (pose) lookAt(pose);
  };
  /** 跳到開始等之前幾秒; 自動鏡頭會自己框住那幾台, 不是自動就飛過去 */
  const jumpToWait = (m: WaitMark) => {
    if (!replay) return;
    const rel = m.from - replay.from;
    seek(Math.max(0, Math.min(duration, rel - EVENT_LEAD_MS)));
    const car = vehicles.get(m.amrIds[0]);
    const pose = car && incidentPoseAt(car, Math.max(0, rel), GONE_MS);
    if (pose && camera.kind === "free") cameraRef.current?.flyTo(pose.x, pose.y, 20);
  };
  const markText = (m: WaitMark) => {
    const time = waitedText(m.to - m.from);
    return m.wait
      ? t("fleet_replay.event_wait", { id: m.wait.amrId, ids: m.wait.blockers.join("、"), loc: m.wait.locationId, time })
      : t("fleet_replay.event_mutual", { ids: m.amrIds.join("、"), time });
  };

  const rowCount = events.length + marks.length;
  /** 事件和等待照時間排在一起; 打開清單才算 (播放時一秒重畫十次) */
  const eventRows = () =>
    [
      ...events.map((e) => ({ at: e.at, color: EVENT_COLOR[e.kind], text: `${e.amrId} · ${e.text}`, missionId: e.missionId, go: () => jumpTo(e) })),
      ...marks.map((m) => ({ at: m.from, color: m.mutual ? MUTUAL_COLOR : WAIT_COLOR, text: markText(m), missionId: undefined, go: () => jumpToWait(m) })),
    ].sort((a, b) => a.at - b.at);
  const eventList = () => (
    <EventList>
      {eventRows().map((e, i) => (
        <button key={`${e.at}-${i}`} type="button" onClick={e.go}>
          <span style={{ color: e.color }}>●</span>
          <span className="at">{dayjs(e.at).format("HH:mm:ss")}</span>
          <span>{e.text}</span>
          {e.missionId && (
            <span
              role="button"
              style={{ marginLeft: "auto", color: "var(--c-primary, #1677ff)" }}
              onClick={(ev) => {
                ev.stopPropagation();
                setMissionId(e.missionId!);
              }}
            >
              {t("fleet_replay.mission_detail")}
            </span>
          )}
        </button>
      ))}
      {eventsTruncated && <div style={{ padding: 6, fontSize: 12 }}>{t("fleet_replay.events_truncated")}</div>}
    </EventList>
  );

  const bounds = useMemo<Bounds | null>(
    () =>
      map
        ? {
            minX: map.mapOriginX,
            minY: map.mapOriginY,
            maxX: map.mapOriginX + map.mapWidth * map.mapResolution,
            maxY: map.mapOriginY + map.mapHeight * map.mapResolution,
          }
        : null,
    [map],
  );
  /** 點位的範圍: 看整張地圖時對準這裡; 沒有點位就看整張底圖 */
  const home = useMemo<Bounds | null>(() => pointsBounds(map?.locations ?? [], bounds), [map, bounds]);
  const roads = useMemo<Segment[]>(
    () => (map?.roads ?? []).map((r) => ({ x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, color: r.priority === 1 ? colors.mapRoadPriority : colors.mapRoad })),
    [map, colors],
  );
  const roadById = useMemo(() => new Map((map?.roads ?? []).map((r): [string, Segment] => [r.roadId, { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 }])), [map]);
  const points = useMemo<Dot[]>(
    () =>
      (map?.locations ?? [])
        .filter((l) => isPointAreaType(l.areaType))
        .map((l) => ({ id: l.locationId.toString(), x: l.x, y: l.y, color: l.canRotate ? colors.mapPointRotate : colors.mapPoint })),
    [map, colors],
  );

  const clockText = replay ? dayjs(at).format("MM/DD HH:mm:ss") : "";
  const cameraBar = (inScene: boolean) => (
    <CameraBar
      camera={camera}
      onChange={setCamera}
      amrIds={amrIds}
      suggested={focusAmr ?? waits[0]?.amrId ?? movingIds[0] ?? null}
      onWhole={
        inScene
          ? () => {
              setCamera({ kind: "free" });
              cameraRef.current?.reset();
            }
          : undefined
      }
    />
  );
  /** 後端更新前存的回放: 交管狀態不完整, 要讓人知道 */
  const note =
    mode !== "replay" || !replay
      ? null
      : trafficMissing
        ? t("fleet_replay.note_no_traffic")
        : traffic && traffic.waitsFromLogUntil !== null
          ? t("fleet_replay.note_from_log", { time: dayjs(traffic.waitsFromLogUntil).format("MM/DD HH:mm:ss") })
          : null;
  return (
    <Root data-testid="track-replay">
      <div className="top">
      <div className={filming ? "scene filming" : "scene"}>
        <div
          className="stage"
          ref={stageRef}
          style={filming ? { width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${stageScale})` } : undefined}
          onWheelCapture={onZoom}
          onTouchMoveCapture={(e) => e.touches.length > 1 && onZoom()}
          onPointerDownCapture={(e) => (pressedAt.current = { x: e.clientX, y: e.clientY })}
          onPointerMoveCapture={(e) => {
            const p = pressedAt.current;
            if (!p || !e.buttons || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return;
            pressedAt.current = null;
            takeOver();
          }}
        >
        <Scene3D
          bounds={bounds}
          home={home}
          background={theme.colors.bgMuted}
          gridColor={theme.colors.border}
          dark={theme.mode === "dark"}
          follow={follow}
          drive={camera.kind === "follow" && camera.drive}
          frame={autoOn ? frame : null}
          maxDpr={filming?.video ? filming.video.height / STAGE_H : undefined}
          apiRef={cameraRef}
        >
          {filming && <VideoFrames onFrame={onFrame} />}
          {map?.imageUrl && (
            <MapGround
              url={map.imageUrl}
              widthPx={map.mapWidth}
              heightPx={map.mapHeight}
              originX={map.mapOriginX}
              originY={map.mapOriginY}
              metersPerPx={map.mapResolution}
              recolor={recolor}
            />
          )}
          <Roads3D segments={roads} color={colors.mapRoad} />
          <Dots3D dots={points} />
          {mode === "replay" && history && <Devices3D placements={placements} history={history} />}
          {mode === "heat" && heat && <HeatLayer3D heat={heat} metric={metric} />}
          {mode === "replay" &&
            (replay?.vehicles ?? []).map((v) => {
              const model = vehicleModelFor(v.amrId, robotTypes);
              const common = {
                id: v.amrId,
                source,
                onSelect: openMissionOf,
                labelOnHover: false,
                label: <VehicleLabel name={v.amrId} color={amrColor(v.amrId)} selected={followed === v.amrId} {...labelOf(v.amrId)} />,
              };
              return (
                <ModelBoundary key={v.amrId} resetKeys={[model.url]} fallback={<Vehicle3D model={FORKLIFT_MODEL} {...common} />}>
                  <Vehicle3D model={model} {...common} />
                </ModelBoundary>
              );
            })}
          {mode === "replay" && traffic && (
            <ReplayTraffic3D
              claims={claims}
              waits={waits}
              now={Math.floor(at / 1000) * 1000}
              locations={locations}
              roads={roadById}
              named={named}
              ids={amrIdSet}
              poseOf={poseOf}
            />
          )}
        </Scene3D>
        {mode === "replay" && amrIds.length > 0 && <ReplayInfo at={at} speed={speed} waits={waits} events={recentEvents} />}
        </div>
        {mode === "replay" && amrIds.length > 0 && !filming && <div className="camera">{cameraBar(true)}</div>}
        {filming && replay && (
          <FilmingBar
            percent={((at - filming.from) / Math.max(1, filming.to - filming.from)) * 100}
            leftMs={(filming.to - at) / speed}
            camera={cameraBar(false)}
            onStop={stop}
            onCancel={cancel}
          />
        )}
      </div>
      {mode === "replay" && carry && (
        <aside className="missions" data-testid="replay-missions">
          <MissionTable replay={tableReplay} />
        </aside>
      )}
      </div>
      {mode === "replay" && (
        <div className="bar">
          <Button
            size="small"
            type="primary"
            icon={playing ? <PauseOutlined /> : <CaretRightOutlined />}
            disabled={!duration}
            onClick={() => {
              if (playing) return pause();
              if (timeRef.current >= duration) seek(0);
              play();
            }}
            data-testid="track-play"
            aria-label={playing ? t("sim_v2.result.pause") : t("sim_v2.result.play")}
          />
          <Select size="small" value={speed} style={{ width: 84 }} options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} onChange={setSpeed} />
          <div className="track">
            <div className="ticks">
              {duration > 0 &&
                events.map((e, i) => {
                  const pos = ((e.at - (replay?.from ?? 0)) / duration) * 100;
                  if (pos < 0 || pos > 100) return null;
                  return (
                    <button
                      key={`${e.at}-${i}`}
                      type="button"
                      className="tick"
                      title={`${dayjs(e.at).format("HH:mm:ss")} ${e.amrId} ${e.text}`}
                      style={{ left: `${pos}%`, background: EVENT_COLOR[e.kind] }}
                      onClick={() => jumpTo(e)}
                    />
                  );
                })}
            </div>
            <div className="waits">
              {duration > 0 &&
                marks.map((m, i) => {
                  const from = Math.max(0, m.from - (replay?.from ?? 0)) / duration;
                  const to = Math.min(duration, m.to - (replay?.from ?? 0)) / duration;
                  return (
                    <button
                      key={`${m.from}-${i}`}
                      type="button"
                      className="wait"
                      title={`${dayjs(m.from).format("HH:mm:ss")} ${markText(m)}`}
                      style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%`, background: m.mutual ? MUTUAL_COLOR : WAIT_COLOR, zIndex: m.mutual ? 1 : 0 }}
                      onClick={() => jumpToWait(m)}
                    />
                  );
                })}
            </div>
            <Slider
              min={0}
              max={Math.max(1, Math.round(duration / 1000))}
              step={1}
              value={time / 1000}
              tooltip={{ formatter: (v) => (replay ? dayjs(replay.from + (v ?? 0) * 1000).format("HH:mm:ss") : "") }}
              onChange={(v) => seek(v * 1000)}
              data-testid="track-timeline"
            />
          </div>
          <span className="time" data-testid="track-time">
            {clockText}
          </span>
          <Popover trigger="click" placement="topRight" content={rowCount ? eventList : t("fleet_replay.events_none")}>
            <Button size="small" icon={<UnorderedListOutlined />} data-testid="track-events">
              {t("fleet_replay.events_btn", { n: rowCount })}
            </Button>
          </Popover>
          <Button
            size="small"
            icon={<ExportOutlined />}
            disabled={!duration || !amrIds.length}
            loading={!!phase}
            onClick={() => {
              pause();
              setExportOpen(true);
            }}
            data-testid="track-export"
          >
            {t(phase?.kind === "packing" ? "fleet_replay.export_packing" : "fleet_replay.export_btn")}
          </Button>
        </div>
      )}
      {note && <div className="note">{note}</div>}
      {exportOpen && replay && (
        <ExportDialog
          whole={{ from: replay.from, to: replay.to }}
          at={at}
          marks={marks}
          camera={cameraBar(false)}
          onClose={() => setExportOpen(false)}
          onStart={(job: ExportJob) => {
            setExportOpen(false);
            void start(job);
          }}
        />
      )}
      <Modal
        open={!!picked && !filming}
        onCancel={() => setPicked(null)}
        footer={null}
        title={picked ? t("fleet_replay.cargo_title", { id: picked.locationId, time: clockText }) : ""}
        destroyOnClose
      >
        {pickedCargo.length === 0 ? (
          <Empty description={t("fleet_replay.cargo_none")} />
        ) : (
          pickedCargo.map((c) => (
            <Descriptions key={c.cargoId} size="small" column={1} bordered style={{ marginBottom: 12 }}>
              <Descriptions.Item label={t("fleet_replay.cargo_id")}>{c.customId ?? c.cargoId}</Descriptions.Item>
              {c.typeName && <Descriptions.Item label={t("fleet_replay.cargo_type")}>{c.typeName}</Descriptions.Item>}
              {c.level !== null && <Descriptions.Item label={t("fleet_replay.cargo_level")}>L{c.level}</Descriptions.Item>}
              <Descriptions.Item label={t("fleet_replay.cargo_since")}>{dayjs(c.from).format("MM/DD HH:mm:ss")}</Descriptions.Item>
              {c.amrId && <Descriptions.Item label={t("fleet_replay.cargo_by")}>{c.amrId}</Descriptions.Item>}
              {c.missionId && <Descriptions.Item label={t("fleet_replay.cargo_mission")}>{c.missionId}</Descriptions.Item>}
              {c.metadata && typeof c.metadata === "object"
                ? Object.entries(c.metadata as Record<string, unknown>).map(([k, v]) => (
                    <Descriptions.Item key={k} label={k}>
                      {typeof v === "object" ? JSON.stringify(v) : String(v)}
                    </Descriptions.Item>
                  ))
                : null}
            </Descriptions>
          ))
        )}
      </Modal>
      <MissionDetailModal missionId={missionId} onClose={() => setMissionId(null)} />
      {mode === "replay" && focusAmr && (
        <div className="focus">
          <Tag closable onClose={onClearFocus} color="blue">
            {t("fleet_replay.focus_chip", { id: focusAmr })}
          </Tag>
        </div>
      )}
    </Root>
  );
};

export default TrackReplay3D;

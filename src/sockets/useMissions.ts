import type { EtaFields } from "@/utils/eta";
import { useEffect, useState } from "react";
import {
  filter,
  from,
  fromEventPattern,
  map,
  pluck,
  share,
  distinctUntilChanged,
  switchMap,
} from "rxjs";
import { isDefined, objectKeys } from "ts-extras";
import {
  array,
  boolean,
  date,
  mixed,
  number,
  object,
  string,
  ValidationError,
} from "yup";
import { InferObservableType } from "@/utils/globalType";
import { io } from "./socketConnect";
import { CancelReason, MissionStatus } from "@/types/mission";
import { deepEqual } from "@/utils/deepEqual";

const missionTypeMap = {
  sprinkle: "sprinkle",
  shipment: "shipment",
  custom: "custom",
  "remove-pallet": "remove-pallet",
  "plain-move": "plain-move",
  "deliver-pallet": "deliver-pallet",
} as const;

const missionStatusMap = {
  PENDING: "pending",
  ASSIGNED: "assigned",
  EXECUTING: "executing",
  ABORTING: "aborting",
  CANCELED: "canceled",
  COMPLETED: "completed",
  WAITING: "waiting",
} as const;

const schema = () =>
  object({
    missions: array(
      object({
        amrId: string().optional().nullable(),
        missionId: string().required(),
        sub_name: string().required(),
        full_name: array(string().optional()).required().nullable(),
        category: array(string().optional()).required(),
        missionType: mixed<keyof typeof missionTypeMap>()
          .oneOf(objectKeys(missionTypeMap))
          .required(),
        missionStatus: mixed<keyof typeof missionStatusMap>()
          .oneOf(objectKeys(missionStatusMap))
          .required(),
        manualMode: boolean().required(),
        emergencyBtn: boolean().required(),
        recoveryBtn: boolean().optional(),
        warningIdList: array(number().optional()).optional(),
        createdAt: date().required(),
        assignedAt: date().optional(),
        startedAt: date().optional(),
        completedAt: date().optional(),
        info: string().optional().nullable(),
        cancelReason: number().optional().nullable(),
        dispatchReason: number().optional().nullable(),
        /** WAITING 任務在等什麼 */
        message: string().optional().nullable(),
        status: number().required(),
        order: number().required(),
        priority: number().required(),
        /** 預計完成 / 開始時間 (毫秒), 後端估得出來才有 */
        etaFinishAt: number().optional(),
        etaStartAt: number().optional(),
        etaApprox: boolean().optional(),
      }).required()
    ).required(),
  }).required();

export const missionReports$ = fromEventPattern(
  (next) => {
    io.on("mission", next);
    return next;
  },
  (next) => {
    io.off("mission", next);
  }
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .validate(msg, { stripUnknown: true })
        .catch((err: ValidationError) => {
          console.error(err.message);
          console.error("mission socket schema mismatch: ", err.value);
          return undefined;
        })
    )
  ),
  filter(isDefined),
  map((e) => {
    const missions = e.missions.map((m) => ({
      ...m,
      key: m.missionId,
      missionType: missionTypeMap[m.missionType],
      missionStatus: missionStatusMap[m.missionStatus],
    }));

    return {
      ...e,
      missions,
    };
  }),
  share()
);

export const useMissions = () => {
  const [missions, setMissions] = useState<
    InferObservableType<typeof missionReports$>["missions"]
  >([]);
  useEffect(() => {
    const sub = missionReports$
      .pipe(
        pluck("missions"),
        distinctUntilChanged(
          (prev, curr) => deepEqual(prev, curr)
        )
      )
      .subscribe((ms) => {
        setMissions(ms);
      });

    return () => {
      sub.unsubscribe();
    };
  }, []);
  return { missions };
};

export const useMissionsOnce = () => {
  const [missions, setMissions] = useState<
    InferObservableType<typeof missionReports$>["missions"]
  >([]);
  useEffect(() => {
    const sub = missionReports$.pipe(pluck("missions")).subscribe((ms) => {
      setMissions(ms);
      sub.unsubscribe();
    });
  }, []);
  return { missions };
};

// mission socket 會把這台車佇列中的任務一起送過來(含已結束的), 所以要用
// 白名單挑出還沒結束的, 並依「這台車現在在做什麼」的優先度排序:
// 正在跑的 > 已派給車還沒開始的 > 還在排隊的。
const ACTIVE_MISSION_STATUS = ["executing", "aborting", "assigned", "pending"];

const activeRank = (mission: MissionInfo) =>
  ACTIVE_MISSION_STATUS.indexOf(mission.missionStatus);

/** 只回傳這台車正在執行的任務, 都結束後回 undefined */
export const useActiveMission = (amrId: string) => {
  const [activeMission, setActiveMission] = useState<MissionInfo | undefined>(
    undefined
  );

  useEffect(() => {
    const sub = missionReports$
      .pipe(
        pluck("missions"),
        filter(Array.isArray),
        map(
          (missions: MissionInfo[]) =>
            missions
              .filter((m) => m.amrId === amrId && activeRank(m) !== -1)
              // 同一個狀態的(例如佇列中的好幾筆)再用佇列順序決定
              .sort((a, b) => {
                const rankDiff = activeRank(a) - activeRank(b);
                return rankDiff !== 0 ? rankDiff : a.order - b.order;
              })[0]
        ),
        distinctUntilChanged((a, b) => deepEqual(a, b))
      )
      .subscribe(setActiveMission);

    return () => sub.unsubscribe();
  }, [amrId]);

  return { activeMission };
};

export type MissionInfo = {
  amrId?: string | null;
  missionId: string;
  full_name: (string | undefined)[];
  sub_name: string;
  category: (string | undefined)[];
  missionType: string;
  missionStatus: string;
  manualMode?: boolean | string;
  emergencyBtn?: boolean | string;
  recoveryBtn?: boolean | string;
  warningIdList?: Array<undefined | number>;
  createdAt?: Date;
  assignedAt?: Date;
  startedAt?: Date;
  forkStartAt?: Date;
  forkEndAt?: Date;
  completedAt?: Date;
  info?: string | null;
  cancelReason?: CancelReason;
  /** 派任務的原因代碼 (DispatchReason) */
  dispatchReason?: number | null;
  /** WAITING 任務在等什麼 */
  message?: string | null;
  priority?: number;
  order: number;
  /** 後端的 MissionStatus 數字; missionStatus 是給畫面顯示的文字 */
  status?: MissionStatus;
} & EtaFields;

export type Additional_Mission_Info = {
  missionFullName?: string[];
  loadLocationId?: string;
  offloadLocationId?: string;
  forkStartAt?: Date;
  forkEndAt?: Date;
};

export const useMission = (missionId: string) => {
  const { missions } = useMissions();
  return missions.find((m) => m.missionId === missionId);
};

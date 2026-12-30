import convert from "color-convert";
import { md5 } from "@/utils/md5";
import { useState, useEffect } from "react";
import {
  distinctUntilChanged,
  filter,
  from,
  fromEventPattern,
  map,
  merge,
  MonoTypeOperatorFunction,
  of,
  pluck,
  scan,
  share,
  switchMap,
  tap,
  timer,
  withLatestFrom,
} from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { translate } from "@/i18n";
import { useTranslation } from "react-i18next";
import { Cargo } from "@/types/peripheral";
import { deepEqual } from "@/utils/deepEqual";

export enum MaintenanceLevel {
  /**初始值 */
  UNKNOWN,

  /**  正常可接所有任務 */
  NORMAL,

  /** 不可接所有任務*/
  FORBIDDEN_ALL_MISSION,

  /** 不可接WCS所有任務 */
  FORBIDDEN_WCS_MISSION,

  /** 不可接交管所有任務 */
  FORBIDDEN_RCS_MISSION,

  /** 不可接USER所有任務 */
  FORBIDDEN_USER_MISSION,

  /**不可用壞爛*/
  BROKEN,
}

export type MissionDestination = {
  /** 這一動要去的點位 */
  locationId: string;
  /** 整趟任務的終點 */
  finalLocationId: string;
  name: string;
  /** 這趟任務從哪個點位出發 (派任務當下車子所在的點位); 舊後端沒送是 undefined */
  startLocationId?: string;
  /** 出發點名稱 (第一組 ept_s), 沒有是空字串 */
  startName?: string;
};

export type FleetInfo = {
  IO: {
    connect_status: boolean;
    // baffle_left: boolean;
    // baffle_right: boolean;
    manual_mode: boolean;
    enforce_charge: boolean;
    set_charge: boolean;

    battery_info: {
      low_battery: boolean;
      set_charge: number;
      battery: number;
      voltage: number;
      current: number;
      charging: boolean;
      battery_Temp: number;
      battery_flag0: string;
      battery_flag1: string;
      battery_flag2: string;
      write_battery_info_time: number;
      battery_info_error: unknown[];
    };

    fork: {
      set_clamp: number;
      current_clamp: number;
      set_height: number;
      current_height: number;
      set_move: number;
      current_move: number;
      set_tilt: number;
      current_tilt: number;
      set_shift: number;
      current_shift: number;
    };
    front_2d_layer: number;
    enable_2d_lidar: boolean;
    obstacle_2d_signal: boolean;
    obstacle_rear_2d_signal: boolean;
    obstacle_3d_signal: boolean;
    enable_recovery: boolean;
    enable_reboot: boolean;
    enable_tip: boolean;
    tip_left: boolean;
    tip_right: boolean;
    set_height: number;
    current_height: number;
    linear_x: number;
    angular_z: number;
    odom_x: number;
    odom_w: number;
    emergency_signal: string;
    emergency_stop: boolean;
    bumper: boolean;
    recovery: boolean;
  };
  doingTask: boolean;
  /** 目前這一動已經做了多久 (ms), 沒有任務是 null */
  stepWaitMs?: number | null;
  /**
   * 斷線重連後判斷不出這一動有沒有做完, 要人到現場確認; 沒有是 null.
   * askDone: 這一動 (取放貨這類) 可能其實做完了, 才給「直接下一動」
   */
  stepCheck?: { reason: string; since: number; askDone?: boolean } | null;
  /** 這台車為什麼離線 / 還沒上線 (後端判斷); 正常是 null */
  offline?: OfflineInfo | null;
  destination: MissionDestination | null;
  rosStatus: string;
  rosError: string;
  smStatus: string;
  hasCargo: boolean;
  arriveInit: boolean;
  maintenanceLevel: MaintenanceLevel;
  isOverdue?: boolean;
  networkDelay?: number;
  isPosAccurate?: boolean;
  rosbridgeConnect?: boolean;
  amrServiceConnect?: boolean;
};

const schema = () =>
  z.array(
    z.object({
      amrId: z.string(),
      pose: z
        .object({
          x: z.number().optional(),
          y: z.number().optional(),
          yaw: z.number().optional(),
          closeLoc: z.string().optional(),
        })
        .prefault({}),
      IO: z
        .object({
          connect_status: z.boolean().optional(),
          Query: z.string().optional(),
          Set: z.string().optional(),
          MultiSet: z.string().optional(),
          error_code: z.string().optional(),
          error_info: z.string().optional(),
          enable_ultrasoumd: z.boolean().optional(),
          ultrasound: z.string().optional(),
          enable_baffle: z.boolean().optional(),

          baffle_left: z.unknown().nullish(),
          baffle_right: z.unknown().nullish(),
          manual_mode: z.boolean().optional(),
          enforce_charge: z.boolean().optional(),
          set_charge: z.boolean().optional(),
          battery_info: z
            .object({
              low_battery: z.boolean().optional(),
              set_charge: z.number().optional(),
              battery: z.number().optional(),
              voltage: z.number().optional(),
              current: z.number().optional(),
              charging: z.boolean().optional(),
              battery_Temp: z.number().optional(),
              battery_flag0: z.string().optional(),
              battery_flag1: z.string().optional(),
              battery_flag2: z.string().optional(),
              write_battery_info_time: z.number().optional(),
              battery_info_error: z.array(z.unknown()).optional(),
            })
            .prefault({}),

          fork: z
            .object({
              set_clamp: z.number().optional(),
              current_clamp: z.number().optional(),
              set_height: z.number().optional(),
              current_height: z.number().optional(),
              set_move: z.number().optional(),
              current_move: z.number().optional(),
              set_tilt: z.number().optional(),
              current_tilt: z.number().optional(),
              set_shift: z.number().optional(),
              current_shift: z.number().optional(),
            })
            .prefault({}),

          charge_relay_status: z.boolean().optional(),

          voltage: z.number().optional(),
          current: z.number().optional(),

          front_2d_layer: z.number().optional(),
          enable_2d_lidar: z.boolean().optional(),
          obstacle_2d_signal: z.boolean().optional(),
          obstacle_rear_2d_signal: z.boolean().optional(),
          obstacle_3d_signal: z.boolean().optional(),
          enable_recovery: z.boolean().optional(),
          enable_reboot: z.boolean().optional(),
          enable_tip: z.boolean().optional(),
          set_tip: z.number().optional(),
          tip_left: z.boolean().optional(),
          tip_right: z.boolean().optional(),
          set_height: z.number().optional(),
          current_height: z.number().optional(),
          set_linear_x: z.number().optional(),
          linear_x: z.number().optional(),
          angular_z: z.number().optional(),
          odom_x: z.number().optional(),
          odom_y: z.number().optional(),
          odom_w: z.number().optional(),
          emergency_signal: z.string().optional(),
          emergency_stop: z.boolean().optional(),
          bumper: z.boolean().optional(),
          recovery: z.boolean().optional(),
        })
        .nullable()
        .prefault({}),

      rosError: z.string().optional(),
      doingTask: z.boolean().optional(),
      stepWaitMs: z.number().nullish(),
      // 預設 null: 缺的時候不要補成 {}, 不然會被當成「要確認」
      offline: z
        .object({
          code: z.string(),
          level: z.enum(["error", "warn"]),
          title: z.string(),
          hint: z.string(),
          details: z.array(z.string()),
          lastSeenAt: z.number().nullable(),
          since: z.number(),
          carUrl: z.string().nullable(),
        })
        .nullable()
        .default(null),
      stepCheck: z
        .object({
          reason: z.string(),
          since: z.number(),
          askDone: z.boolean().optional(),
        })
        .nullable()
        .default(null),
      isPause: z.boolean().optional(),
      // 車回報的 warning 有 1003 交管暫停中 (後端 FleetAgent 算的)
      isTrafficPaused: z.boolean().optional(),
      rosStatus: z.string().optional(),
      arriveInit: z.boolean().optional().default(false),
      isPosAccurate: z.boolean().optional(),
      smStatus: z.string().optional(),
      hasCargo: z.boolean().optional(),
      cargo: z
        .array(
          z
            .object({
              cargoInfoId: z.string().nullish(),
              customCargoMetadataId: z.string().nullish(),
              metadata: z.string().nullish(),
            })
            .prefault({}),
        )
        .optional(),
      networkDelay: z.number().optional(),
      isOverdue: z.boolean().optional(),
      rosbridgeConnect: z.boolean().optional(),
      amrServiceConnect: z.boolean().optional(),
      maintenanceLevel: z.number().optional(),
      // 該車當前任務的目的地, 沒任務時為 null
      // 欄位都要 nullable: 後端只填得出部分欄位時會給 null,
      // 少一個 nullable 就會讓整包 amr-profile 驗證失敗被丟掉(連帶所有車的資料)
      destination: z
        .object({
          locationId: z.string().nullish(),
          finalLocationId: z.string().nullish(),
          name: z.string().nullish(),
          startLocationId: z.string().nullish(),
          startName: z.string().nullish(),
        })
        .nullable()
        .prefault({}),
    }),
  );

export const profiles$ = fromEventPattern(
  (next) => {
    io.on("amr-profile", next);
    return next;
  },
  (next) => {
    io.off("amr-profile", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .parseAsync(msg as unknown[])
        .catch((err: z.ZodError) => {
          console.error(err.message);
          console.error("amr-profile socket schema mismatch: ", err.issues);
          return undefined;
        }),
    ),
  ),
  filter(isDefined),
  share(),
);

export type Pose = { x: number; y: number; yaw: number };

const sanitizeDegree = (deg: number) => {
  let sanitized = ((deg % 360) + 360) % 360;
  if (sanitized > 180) {
    sanitized -= 360;
  }
  return sanitized;
};

const regularYaw = (): MonoTypeOperatorFunction<Pose> => (source$) => {
  const $coord = source$.pipe(map(({ x, y }) => ({ x, y })));

  const $yaw = source$.pipe(
    pluck("yaw"),
    distinctUntilChanged(),
    scan((acc, cur) => {
      let diff = (((cur - acc) % 360) + 360) % 360;
      diff = diff > 180 ? diff - 360 : diff;
      diff = diff < -180 ? diff + 360 : diff;
      return acc + diff;
    }),
  );
  return $coord.pipe(
    withLatestFrom($yaw),
    map(([{ x, y }, yaw]) => ({ x, y, yaw })),
  );
};

const amrId2Color = (amrId: string) => {
  const seed = parseInt(`0x${md5(amrId)}`, 16);
  const h = seed % 360;
  const s = (seed % 70) + 80;
  const l = (seed % 60) + 10;
  const color = `#${convert.hsl.hex([h, s, l])}`;
  return color;
};

export const useAMR = (amrId: string) => {
  const [pose, setPose] = useState<Pose>();
  const [originPose, setOriginPose] = useState<Pose>();
  const [data, setData] = useState<FleetInfo>();

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );

    const sub1 = profile$
      .pipe(
        pluck("pose"),
        filter(isDefined),
        filter((msg) => {
          return msg.x !== undefined;
        }),
        map(({ x, y, yaw }) => ({
          x: Number((x || 0).toFixed(2)),
          y: Number((y || 0).toFixed(2)),
          yaw: Number((yaw || 0).toFixed(2)),
        })),
        regularYaw(),
        // tap(({ yaw }) => console.log(yaw)),
        distinctUntilChanged(
          (prev, cur) =>
            prev.x === cur.x && prev.y === cur.y && prev.yaw === cur.yaw,
        ),
        // throttleTime(1000),
      )
      .subscribe(({ x, y, yaw }) => {
        setPose({ x, y, yaw });
      });

    const sub2 = profile$.subscribe((fleetInfo) => {
      setData({
        ...(fleetInfo as FleetInfo),
      });
    });

    const sub3 = profile$
      .pipe(
        pluck("pose"),
        filter(isDefined),
        filter((msg) => {
          return msg.x !== undefined;
        }),
        map(({ x, y, yaw }) => ({
          x: Number((x || 0).toFixed(5)),
          y: Number((y || 0).toFixed(5)),
          yaw: Number((yaw || 0).toFixed(5)),
        })),
      )
      .subscribe(({ x, y, yaw }) => {
        setOriginPose({ x, y, yaw: sanitizeDegree(yaw) });
      });

    return () => {
      sub1.unsubscribe();
      sub2.unsubscribe();
      sub3.unsubscribe();
    };
  }, [amrId]);

  return {
    pose,
    originPose,
    data,
    color: amrId2Color(amrId),
  };
};

export const useAmrPose = (amrId: string) => {
  const [pose, setPose] = useState<Pose>();
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );

    const amrPose$ = profile$
      .pipe(
        pluck("pose"),
        filter(isDefined),
        filter((msg) => {
          return msg.x !== undefined;
        }),
        map(({ x, y, yaw }) => ({
          x: Number((x || 0).toFixed(2)),
          y: Number((y || 0).toFixed(2)),
          yaw: Number((yaw || 0).toFixed(2)),
        })),
        // regularYaw(),
        // tap(({ yaw }) => console.log(yaw)),
        distinctUntilChanged(
          (prev, cur) =>
            prev.x === cur.x && prev.y === cur.y && prev.yaw === cur.yaw,
        ),
        // throttleTime(1000),
      )
      .subscribe(({ x, y, yaw }) => {
        setPose({ x, y, yaw });
      });

    return () => {
      amrPose$.unsubscribe();
    };
  }, [amrId]);
  return {
    pose,
  };
};

export const useAmrDestination = (amrId: string) => {
  const [destination, setDestination] = useState<MissionDestination | null>(
    null,
  );

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const destination$ = profile$
      .pipe(
        map((info) => info.destination ?? null),
        distinctUntilChanged((pre, cur) => deepEqual(pre, cur)),
      )
      .subscribe((d) => {
        setDestination((d as MissionDestination | null) ?? null);
      });

    return () => {
      destination$.unsubscribe();
    };
  }, [amrId]);

  return { destination };
};

export const useAllAmrDestinations = () => {
  const [destinations, setDestinations] = useState<
    Record<string, MissionDestination>
  >({});

  useEffect(() => {
    const destinations$ = profiles$
      .pipe(
        map((infos) =>
          infos.reduce<Record<string, MissionDestination>>((acc, info) => {
            // 離線車不會從 amr-profile 陣列消失, 只是 isOverdue 變 true,
            // 而它的 destination 還停在下線前的殘值。不濾掉的話目的地標籤會永遠留在圖上。
            // 判準與地圖上車輛圖示一致(見 AllAMRs/components/AMR.tsx), 車不見標籤就跟著不見。
            // 註: 不能用 arriveInit, 它 schema 上 default(false), 正常在跑的車也可能是 false。
            if (info.isOverdue) return acc;

            const locationId = info.destination?.locationId;
            const finalLocationId = info.destination?.finalLocationId;
            const name = info.destination?.name;

            if (!locationId && !finalLocationId && !name) return acc;

            acc[info.amrId] = {
              locationId: locationId ?? "",
              finalLocationId: finalLocationId ?? "",
              name: name ?? "",
            };

            return acc;
          }, {}),
        ),
        distinctUntilChanged((pre, cur) => deepEqual(pre, cur)),
      )
      .subscribe(setDestinations);

    return () => {
      destinations$.unsubscribe();
    };
  }, []);

  return destinations;
};

export const useIsLogIn = (amrId: string) => {
  const [data, setData] = useState({
    isOnline: false,
    networkDelay: 0,
    isOverdue: true,
    isPosAccurate: false,
    hasServiceInterruption: false,
  });

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const logIn$ = profile$
      .pipe(
        map((info) => ({
          isOnline: info.arriveInit,
          delay: info.networkDelay,
          isOverdue: info.isOverdue,
          isPosAccurate: info.isPosAccurate,
          rosbridgeConnect: info.rosbridgeConnect,
          amrServiceConnect: info.amrServiceConnect,
        })),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe(
        ({
          isOnline,
          delay,
          isOverdue,
          isPosAccurate,
          rosbridgeConnect,
          amrServiceConnect,
        }) => {
          setData({
            isOnline,
            isOverdue: isOverdue || false,
            networkDelay: delay || 0,
            isPosAccurate: isPosAccurate || false,
            hasServiceInterruption:
              rosbridgeConnect === false || amrServiceConnect === false,
          });
        },
      );

    return () => {
      logIn$.unsubscribe();
    };
  }, [amrId]);

  return data;
};

export const useAllAmrStatus = () => {
  const [data, setData] = useState<
    {
      amrId: string;
      isOnline: boolean;
      networkDelay: number;
      isOverdue: boolean;
      isPosAccurate: boolean;
      hasServiceInterruption: boolean;
    }[]
  >([]);

  useEffect(() => {
    const profile$ = profiles$.pipe(filter(isDefined), share());
    const logIn$ = profile$
      .pipe(
        map(
          (infos) =>
            infos
              .map((info) => ({
                amrId: info.amrId,
                isOnline: info.arriveInit,
                networkDelay: info.networkDelay || 0,
                isOverdue: info.isOverdue || false,
                isPosAccurate: info.isPosAccurate || false,
                hasServiceInterruption:
                  info.rosbridgeConnect === false ||
                  info.amrServiceConnect === false,
              }))
              .sort((a, b) => a.amrId.localeCompare(b.amrId)), // <-- sort by amrId
        ),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((amrStatusArr) => {
        setData(amrStatusArr);
      });

    return () => {
      logIn$.unsubscribe();
    };
  }, []);

  return data;
};

export const useCloseLoc = (amrId: string) => {
  const [closeLoc, setCloseLoc] = useState<string | undefined>("-");
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const closeLoc$ = profile$
      .pipe(
        map((info) => info.pose?.closeLoc),
        distinctUntilChanged(),
      )
      .subscribe((closeLoc) =>
        setCloseLoc((pre) => {
          if (!closeLoc) return pre;
          return closeLoc;
        }),
      );

    return () => {
      closeLoc$.unsubscribe();
    };
  }, [amrId]);

  return { closeLoc };
};

export const useAmrDetail = (amrId: string) => {
  const [data, setData] = useState<{
    locationId: string;
    battery: number;
    status: string;
  } | null>(null);

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const sub = profile$
      .pipe(
        map((info) => ({
          locationId: info.pose?.closeLoc ?? "",
          battery: info.IO?.battery_info.battery ?? 0,
          status: info.rosStatus ?? "",
        })),
        distinctUntilChanged(
          (a, b) =>
            a.locationId === b.locationId &&
            a.battery === b.battery &&
            a.status === b.status,
        ),
      )
      .subscribe(setData);

    return () => {
      sub.unsubscribe();
    };
  }, [amrId]);

  return data;
};

export const useBattery = (amrId: string) => {
  const [battery, setBattery] = useState<number | undefined>(undefined);

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const battery$ = profile$
      .pipe(
        map((info) => info.IO?.battery_info.battery),
        distinctUntilChanged(),
      )
      .subscribe((battery) => setBattery(battery));

    return () => {
      battery$.unsubscribe();
    };
  }, [amrId]);

  return { battery };
};

export const usePosIsAccurate = (amrId: string) => {
  const [isPosAccurate, setIsPoseAccurate] = useState<boolean | undefined>(
    undefined,
  );
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const isAccurate$ = profile$
      .pipe(
        map((info) => info.isPosAccurate),
        filter((info) => info !== undefined),
        distinctUntilChanged(),
      )
      .subscribe((isAccurate) => setIsPoseAccurate(isAccurate));

    return () => {
      isAccurate$.unsubscribe();
    };
  }, [amrId]);

  return { isPosAccurate };
};

/**
 * 工作暫停燈: 看車自己回報的 error_info 有沒有 1003 交管暫停中 (後端的 isTrafficPaused, 跟 agvui 一樣),
 * 不是看 isPause (那是「最後送出去的暫停指令」, 車沒收到 / 後端重啟都會跟實際對不上)。
 */
export const useIsPause = (amrId: string) => {
  const [isPause, setIsPause] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const isAccurate$ = profile$
      .pipe(
        map((info) => info.isTrafficPaused),
        filter((info) => info !== undefined),
        distinctUntilChanged(),
      )
      .subscribe((paused) => setIsPause(paused));

    return () => {
      isAccurate$.unsubscribe();
    };
  }, [amrId]);

  return { isPause };
};

export const useYaw = (amrId: string) => {
  const [yaw, setYaw] = useState<number | undefined>(0);
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const yaw$ = profile$
      .pipe(
        // 後端的 yaw 正規化成 0~360 給地圖轉車頭用; 卡片照 ROS 的 -180~180 顯示
        map((info) => info.pose?.yaw),
        filter((v): v is number => v !== undefined),
        map(sanitizeDegree),
        distinctUntilChanged(),
      )
      .subscribe((yaw) => {
        setYaw(yaw);
      });

    return () => {
      yaw$.unsubscribe();
    };
  }, [amrId]);

  return { yaw };
};

export const useAMRAllIO = (amrId: string) => {
  const [io, setIO] = useState<FleetInfo["IO"] | null>(null);

  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const io$ = profile$
      .pipe(
        map((info) => info.IO),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((io) => {
        setIO((io as FleetInfo["IO"]) ?? null);
      });

    return () => {
      io$.unsubscribe();
    };
  }, [amrId]);

  return { io };
};

export const useXY = (amrId: string) => {
  const [loc, setLoc] = useState<{ x: number; y: number } | undefined>();
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const XY$ = profile$
      .pipe(
        map((info) => ({ x: info.pose?.x, y: info.pose?.y })),
        filter((v) => v.x !== undefined && v.y !== undefined),
        distinctUntilChanged((pre, cur) => {
          if (
            pre.x == undefined ||
            pre.y == undefined ||
            cur.x == undefined ||
            cur.y == undefined
          ) {
            return true;
          }
          return cur.x - pre.x < 0.01 && cur.y - pre.y < 0.01;
        }),
      )
      .subscribe((loc) => setLoc(loc as { x: number; y: number } | undefined));

    return () => {
      XY$.unsubscribe();
    };
  }, [amrId]);

  return { loc };
};

export const useAmrStatus = (amrId: string) => {
  const [status, setStatus] = useState<string | undefined>("");
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const battery$ = profile$
      .pipe(
        map((info) => {
          const { rosStatus } = info;

          const statusText = rosStatus
            ? `${translate("normal", String(rosStatus))}`
            : "";
          const tipText = statusText;
          return tipText;
        }),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((info) => {
        setStatus(info);
      });

    return () => {
      battery$.unsubscribe();
    };
  }, [amrId]);

  return { status };
};

/**
 * 車況只要不是「正常」,派車時就會有任務被擋掉(後端 isMaintenancePass)。
 * 還沒收到資料(undefined)不算,免得剛連線時整排卡片閃警示。
 */
export const isMaintenanceBlocking = (level: MaintenanceLevel | undefined) =>
  level !== undefined && level !== MaintenanceLevel.NORMAL;

export const useMaintenanceStatus = (amrId: string) => {
  const [level, setLevel] = useState<MaintenanceLevel | undefined>(undefined);
  const { t } = useTranslation();

  const translateMaintenance = (value: MaintenanceLevel | undefined) => {
    switch (value) {
      case undefined:
        return "";
      case MaintenanceLevel.UNKNOWN:
        return t("maintenance.unknown");
      case MaintenanceLevel.NORMAL:
        return t("maintenance.normal");
      case MaintenanceLevel.FORBIDDEN_ALL_MISSION:
        return t("maintenance.forbidden_all_mission");
      case MaintenanceLevel.FORBIDDEN_WCS_MISSION:
        return t("maintenance.forbidden_wcs_mission");
      case MaintenanceLevel.FORBIDDEN_RCS_MISSION:
        return t("maintenance.forbidden_rcs_mission");
      case MaintenanceLevel.FORBIDDEN_USER_MISSION:
        return t("maintenance.forbidden_user_mission");
      case MaintenanceLevel.BROKEN:
        return t("maintenance.broken");
      default:
        // 資料庫預設值不在列舉裡,後端一樣當成不能接任務
        return t("maintenance.unknown");
    }
  };

  useEffect(() => {
    const maintenance$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const battery$ = maintenance$
      .pipe(
        map((info) => info.maintenanceLevel as MaintenanceLevel | undefined),
        distinctUntilChanged(),
      )
      .subscribe((maintenanceLevel) => {
        setLevel(maintenanceLevel);
      });

    return () => {
      battery$.unsubscribe();
    };
  }, [amrId]);

  return {
    status: translateMaintenance(level),
    level,
    blocking: isMaintenanceBlocking(level),
  };
};

export const useIsWorking = (amrId: string) => {
  const [isWorking, setIsWorking] = useState<boolean | undefined>(false);
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const isWorking$ = profile$
      .pipe(
        map((info) => info.doingTask),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((isWorking) => setIsWorking(isWorking));

    return () => {
      isWorking$.unsubscribe();
    };
  }, [amrId]);

  return { isWorking };
};

/** 這一動已經等了多久 (ms); 沒有任務是 null。每 0.5 秒會更新一次 */
export const useStepWaitMs = (amrId: string) => {
  const [stepWaitMs, setStepWaitMs] = useState<number | null>(null);
  useEffect(() => {
    const sub = profiles$
      .pipe(
        map((p) => p.find((x) => x.amrId === amrId)),
        filter(isDefined),
        map((info) => info.stepWaitMs ?? null),
        // 只在「秒」變的時候才更新畫面
        distinctUntilChanged(
          (pre, cur) =>
            pre === cur ||
            (pre !== null &&
              cur !== null &&
              Math.floor(pre / 1000) === Math.floor(cur / 1000)),
        ),
      )
      .subscribe(setStepWaitMs);
    return () => sub.unsubscribe();
  }, [amrId]);
  return stepWaitMs;
};

/** 車輛離線 / 還沒上線的最可能原因 (後端判斷), 給 FAE 看 */
export type OfflineInfo = {
  code: string;
  level: "error" | "warn";
  title: string;
  hint: string;
  details: string[];
  lastSeenAt: number | null;
  since: number;
  carUrl: string | null;
};

export const useOfflineInfo = (amrId: string) => {
  const [info, setInfo] = useState<OfflineInfo | null>(null);
  useEffect(() => {
    const sub = profiles$
      .pipe(
        map((p) => p.find((x) => x.amrId === amrId)),
        filter(isDefined),
        map((i) => (i.offline as OfflineInfo | null | undefined) ?? null),
        distinctUntilChanged((pre, cur) => deepEqual(pre, cur)),
      )
      .subscribe(setInfo);
    return () => sub.unsubscribe();
  }, [amrId]);
  return info;
};

/** 斷線重連後要人確認的這一動 (原因 + 從什麼時候開始); 沒有是 null */
export const useStepCheck = (amrId: string) => {
  const [stepCheck, setStepCheck] = useState<{
    reason: string;
    since: number;
    askDone?: boolean;
  } | null>(null);
  useEffect(() => {
    const sub = profiles$
      .pipe(
        map((p) => p.find((x) => x.amrId === amrId)),
        filter(isDefined),
        map((info) => info.stepCheck ?? null),
        distinctUntilChanged(
          (pre, cur) =>
            pre?.reason === cur?.reason &&
            pre?.since === cur?.since &&
            pre?.askDone === cur?.askDone,
        ),
      )
      .subscribe(setStepCheck);
    return () => sub.unsubscribe();
  }, [amrId]);
  return stepCheck;
};

export const useSpeed = (amrId: string, timeoutMs: number = 5000) => {
  const [speed, setSpeed] = useState<number | undefined>(0);

  useEffect(() => {
    const sub = profiles$
      .pipe(
        map((p) => p.find((x) => x.amrId === amrId)),
        filter(isDefined),
        map((info) => info.IO?.linear_x),
        filter(isDefined),
        // switchMap 會在每次收到新速度時，重啟一個計時器
        switchMap((val) =>
          merge(
            of(val), // 立即發送當前速度
            timer(timeoutMs).pipe(map(() => 0)), // 若 timeoutMs 內沒收到新資料，發送 0
          ),
        ),
      )
      .subscribe(setSpeed);

    return () => sub.unsubscribe();
  }, [amrId, timeoutMs]);

  return { speed };
};

export const useIsManual = (amrId: string) => {
  const [isManual, setIsManual] = useState<boolean | undefined>(false);
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const manual$ = profile$
      .pipe(
        map((info) => info.IO?.manual_mode),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((isWorking) => setIsManual(isWorking));

    return () => {
      manual$.unsubscribe();
    };
  }, [amrId]);

  return { isManual };
};

export const useIsCarry = (amrId: string) => {
  const [isCarry, setIsCarry] = useState<{
    isCarry: boolean;
    cargo: Cargo[];
  }>({
    isCarry: false,
    cargo: [],
  });
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const isCarry$ = profile$
      .pipe(
        map((info) => ({
          hasCargo: info.hasCargo || false,
          cargo: info.cargo as Cargo[],
        })),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe(({ hasCargo, cargo }) =>
        setIsCarry({ isCarry: hasCargo, cargo }),
      );

    return () => {
      isCarry$.unsubscribe();
    };
  }, [amrId]);

  return isCarry;
};

export const useIsCharging = (amrId: string) => {
  const [isCharge, setIsCharge] = useState<boolean | undefined>(false);
  useEffect(() => {
    const profile$ = profiles$.pipe(
      map((p) => p.find((x) => x.amrId === amrId)),
      filter(isDefined),
      share(),
    );
    const isCarry$ = profile$
      .pipe(
        map((info) => info.IO?.battery_info.charging),
        distinctUntilChanged((pre, current) => deepEqual(pre, current)),
      )
      .subscribe((isWorking) => setIsCharge(isWorking));

    return () => {
      isCarry$.unsubscribe();
    };
  }, [amrId]);

  return { isCharge };
};

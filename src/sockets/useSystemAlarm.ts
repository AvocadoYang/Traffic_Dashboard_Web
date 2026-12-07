import { filter, from, fromEventPattern, share, switchMap, tap } from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { useEffect, useState } from "react";

export type SystemAlarmData = {
  level: number;
  message: string;
  alarmType: AlarmType;
  /** 告警代碼 (system_alarm.code); 舊後端沒送 */
  code?: number;
  tstamp?: Date;
};

const schema = () =>
  z.object({
    level: z.number(),
    message: z.string(),
    alarmType: z.string(),
    code: z.number().optional(),
  });

const warningId$ = fromEventPattern(
  (next) => {
    io.on("report-system-alarm", next);
    return next;
  },
  (next) => {
    io.off("report-system-alarm", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .parseAsync(msg)
        .catch((err: z.ZodError) => {
          console.error(err.message);
          console.error(
            "claimed-resources socket schema mismatch: ",
            err.issues,
          );
          return undefined;
        }),
    ),
  ),
  filter(isDefined),
  share(),
);

export type AlarmType = "error" | "warn" | "success" | "info";

export const useSystemAlarm = () => {
  const [warningList, setWarningList] = useState<SystemAlarmData>({
    message: "",
    level: 0,
    tstamp: undefined,
    alarmType: "error",
  });
  useEffect(() => {
    const sub = warningId$.subscribe((infos) => {
      setWarningList({
        ...infos,
        alarmType: infos.alarmType as AlarmType,
        // 後端有時會帶 tstamp, schema 沒宣告
        tstamp: (infos as { tstamp?: Date }).tstamp || new Date(),
      });
    });
    return () => {
      sub.unsubscribe();
    };
  }, []);
  return warningList;
};

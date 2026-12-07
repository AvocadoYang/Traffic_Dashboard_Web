import { filter, from, fromEventPattern, share, switchMap, tap } from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { useEffect, useState } from "react";

type WarningData = {
  warningId: string;
  info: string;
  debug?: string;
};

const schema = () =>
  z
    .array(
      z.object({
        amrId: z.string(),
        message: z.array(
          z.object({
            warningId: z.string(),
            info: z.string(),
            debug: z.string().optional(),
          }),
        ),
      }),
    )
    .optional();

export const warningId$ = fromEventPattern(
  (next) => {
    io.on("car-error-info", next);
    return next;
  },
  (next) => {
    io.off("car-error-info", next);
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

export const useWarningId = () => {
  const [warningList, setWarningList] = useState<Map<string, WarningData[]>>();
  useEffect(() => {
    const sub = warningId$.subscribe((infos) => {
      if (!infos.length) return;

      const errorMap = new Map<string, WarningData[]>();
      infos.forEach((info) => {
        errorMap.set(info.amrId, info.message);
      });
      setWarningList(errorMap);
    });
    return () => {
      sub.unsubscribe();
    };
  }, []);
  return warningList;
};

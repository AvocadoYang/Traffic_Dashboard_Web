import {
  distinctUntilChanged,
  filter,
  from,
  fromEventPattern,
  share,
  switchMap,
} from "rxjs";
import { isDefined } from "ts-extras";
import { io } from "./socketConnect";
import { useState, useEffect } from "react";
import { z } from "zod";
import { deepEqual } from "@/utils/deepEqual";

const schema = z.object({
  robot: z
    .array(
      z.object({
        id: z.string(),
        serialNum: z.string(),
        script_placement_location: z.string(),
      }),
    )
    .optional(),
  isSimulate: z.boolean(),
  scriptName: z.string(),
  scale: z.number(),
  result: z.string(),
});

const getC$ = fromEventPattern(
  (next) => {
    io.on("mock-info", next);
    return next;
  },
  (next) => {
    io.off("mock-info", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema.parseAsync(msg).catch((err: z.ZodError) => {
        console.error(err.message);
        console.error("script mismatch: ", err.issues);
        return undefined;
      }),
    ),
  ),
  filter(isDefined),
  share(),
);

export type Mock_Info = z.infer<typeof schema>;

export const useMockInfo = () => {
  const [cycleData, setCycleData] = useState<Mock_Info>();

  useEffect(() => {
    const scriptStatus = getC$
      .pipe(distinctUntilChanged((prev, curr) => deepEqual(prev, curr)))
      .subscribe((data) => {
        setCycleData(data);
      });

    return () => {
      scriptStatus.unsubscribe();
    };
  }, []);

  return cycleData;
};

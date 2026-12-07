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

const schema = z.string();

const getC$ = fromEventPattern(
  (next) => {
    io.on("ecs-transaction-response", next);
    return next;
  },
  (next) => {
    io.off("ecs-transaction-response", next);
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

export const useEcsTransactionResp = () => {
  const [data, setData] = useState<string>("");

  useEffect(() => {
    const scriptStatus = getC$
      .pipe(distinctUntilChanged((prev, curr) => deepEqual(prev, curr)))
      .subscribe((data) => {
        setData(data);
      });

    return () => {
      scriptStatus.unsubscribe();
    };
  }, []);

  return data;
};

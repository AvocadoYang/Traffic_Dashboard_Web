import { filter, from, fromEventPattern, share, switchMap } from "rxjs";
import { isDefined } from "ts-extras";
import { io } from "./socketConnect";
import { useState, useEffect } from "react";
import { z } from "zod";

const schema = z.string();

const getC$ = fromEventPattern(
  (next) => {
    io.on("timeline", next);
    return next;
  },
  (next) => {
    io.off("timeline", next);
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

export const useTimelineSocket = () => {
  const [data, setData] = useState<string>("00:00:00");

  useEffect(() => {
    const scriptStatus = getC$.subscribe((data) => {
      setData(data);
    });

    return () => {
      scriptStatus.unsubscribe();
    };
  }, []);

  return data;
};

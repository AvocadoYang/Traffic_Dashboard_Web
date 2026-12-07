import { filter, from, fromEventPattern, share, switchMap, tap } from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { useEffect, useState } from "react";

const schema = () =>
  z.object({
    amrId: z.string(),
    state: z.string(),
  });

const state$ = fromEventPattern(
  (next) => {
    io.on("amr-state", next);
    return next;
  },
  (next) => {
    io.off("amr-state", next);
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

export const useSystemState = (amrId: string) => {
  const [s, setS] = useState<{ amrId: string; state: string }>();
  useEffect(() => {
    const sub = state$
      .pipe(filter((e) => e.amrId === amrId))
      .subscribe((infos) => {
        setS(infos);
      });
    return () => {
      sub.unsubscribe();
    };
  }, []);
  return s;
};

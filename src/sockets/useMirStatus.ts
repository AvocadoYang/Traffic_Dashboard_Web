import { useEffect, useState } from "react";
import {
  distinctUntilChanged,
  filter,
  from,
  fromEventPattern,
  map,
  share,
  switchMap,
  tap,
} from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { deepEqual } from "@/utils/deepEqual";

const schema = () => {
  return z.object({
    amrId: z.string(),
    status: z.string(),
    active_groups_id: z.string(),
    active_map_id: z.string(),
    protectiveStop: z.boolean(),
  });
};

export const amrStatus$ = fromEventPattern(
  (next) => {
    io.on("mir-status", next);
    return next;
  },
  (next) => {
    io.off("mir-status", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .parseAsync(msg as unknown[])
        .catch((err: z.ZodError) => {
          console.error(err.message);
          console.error("mir status socket schema mismatch: ", err.issues);
          return undefined;
        }),
    ),
  ),
  filter(isDefined),
  share(),
);

const MiR_Status_IO = {
  status: "",
  active_groups_id: "",
  active_map_id: "",
  amrId: "",
  protectiveStop: false,
};

/** MiR 閒置可接任務的狀態字串 */
export const MIR_READY_STATUS = "Ready";

/** 每台車最新的 MiR 狀態 (amrId → status / protectiveStop); 只記收到過的車 */
export const useAllMiRStatus = () => {
  const [byAmr, setByAmr] = useState<
    Record<string, { status: string; protectiveStop: boolean }>
  >({});
  useEffect(() => {
    const sub = amrStatus$.subscribe(({ amrId, status, protectiveStop }) =>
      setByAmr((prev) => {
        const cur = prev[amrId];
        if (cur?.status === status && cur.protectiveStop === protectiveStop)
          return prev;
        return { ...prev, [amrId]: { status, protectiveStop } };
      }),
    );
    return () => sub.unsubscribe();
  }, []);
  return byAmr;
};

export const useMiRStatus = (amrId: string) => {
  const [MiR_Status, setMiRStatus] =
    useState<typeof MiR_Status_IO>(MiR_Status_IO);
  useEffect(() => {
    const mirStatus$ = amrStatus$.pipe(
      filter((status_info) => status_info.amrId == amrId),
      filter(isDefined),
      share(),
    );
    const isAccurate$ = mirStatus$
      .pipe(
        filter((info) => info !== undefined),
        distinctUntilChanged((pre, curr) => deepEqual(pre, curr)),
      )
      .subscribe((status_info) => setMiRStatus(status_info));

    return () => {
      isAccurate$.unsubscribe();
    };
  }, [amrId]);

  return MiR_Status;
};

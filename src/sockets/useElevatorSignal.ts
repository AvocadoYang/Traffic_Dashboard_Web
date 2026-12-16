import {
  distinctUntilChanged,
  filter,
  from,
  fromEventPattern,
  map,
  share,
  switchMap,
} from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { useEffect, useState } from "react";

// --- Schema definition ---
const schema = () =>
  z.object({
    right: z
      .object({
        isMLMI01Idle: z.boolean().nullish(),
        isMLFI01Idle: z.boolean().nullish(),
        isMLMI01Auto: z.boolean().nullish(),
        isMLFI01Auto: z.boolean().nullish(),
        isMLO01Auto: z.boolean().nullish(),
        isMLMI01Empty: z.boolean().nullish(),
        isMLFI01Empty: z.boolean().nullish(),
        isMLO01Empty: z.boolean().nullish(),
      })
      .nullable()
      .prefault({}),
    left: z
      .object({
        isMLMI02Idle: z.boolean().nullish(),
        isMLFI02Idle: z.boolean().nullish(),
        isMLMI02Auto: z.boolean().nullish(),
        isMLFI02Auto: z.boolean().nullish(),
        isMLMI02Empty: z.boolean().nullish(),
        isMLFI02Empty: z.boolean().nullish(),
      })
      .nullable()
      .prefault({}),
    side: z.string(), // "left" | "right"
  });

// --- Shared observable for all elevator events ---
const elevator$ = fromEventPattern(
  (next) => {
    io.on("elevator-signal", next);
    return next;
  },
  (next) => {
    io.off("elevator-signal", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .parseAsync(msg)
        .catch((err: z.ZodError) => {
          console.error(err.message);
          console.error("elevator socket schema mismatch: ", err.issues);
          return undefined;
        }),
    ),
  ),
  filter(isDefined),
  share(),
);

// --- Type definitions ---
export type Right_Side_Elevator = {
  isMLMI01Idle?: boolean | null;
  isMLFI01Idle?: boolean | null;
  isMLMI01Auto?: boolean | null;
  isMLFI01Auto?: boolean | null;
  isMLO01Auto?: boolean | null;
  isMLMI01Empty?: boolean | null;
  isMLFI01Empty?: boolean | null;
  isMLO01Empty?: boolean | null;
};

export type Left_Side_Elevator = {
  isMLMI02Idle?: boolean | null;
  isMLFI02Idle?: boolean | null;
  isMLMI02Auto?: boolean | null;
  isMLFI02Auto?: boolean | null;
  isMLMI02Empty?: boolean | null;
  isMLFI02Empty?: boolean | null;
};

// --- Separated hooks ---
export const useRightElevatorSignal = () => {
  const [elevator, setElevator] = useState<Right_Side_Elevator | null>(null);

  useEffect(() => {
    const sub = elevator$
      .pipe(
        filter((msg) => msg.side === "right" && !!msg.right),
        map((msg) => msg.right),
        distinctUntilChanged(),
      )
      .subscribe((right) => {
        setElevator(right);
      });

    return () => sub.unsubscribe();
  }, []);

  return elevator;
};

export const useLeftElevatorSignal = () => {
  const [elevator, setElevator] = useState<Left_Side_Elevator | null>(null);

  useEffect(() => {
    const sub = elevator$
      .pipe(
        filter((msg) => msg.side === "left" && !!msg.left),
        map((msg) => msg.left),
        distinctUntilChanged(),
      )
      .subscribe((left) => {
        setElevator(left);
      });

    return () => sub.unsubscribe();
  }, []);

  return elevator;
};

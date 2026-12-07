import { z } from "zod";
import {
  from,
  fromEventPattern,
  shareReplay,
  switchMap,
  distinctUntilChanged,
} from "rxjs";
import { useEffect, useState } from "react";
import { io } from "./socketConnect";
import { LayerType } from "@/api/type/useLocation";
import { deepEqual } from "@/utils/deepEqual";

export const levelSchema = z
  .looseObject({
    levelName: z.string().nullish(),
    description: z.string().nullish(),
    booked: z.boolean().nullish(),
    cargo_limit: z.number().optional(),
    disable: z.boolean().optional(),
    hasCargo: z.boolean().optional(),
  })
  .prefault({});

export const layerSchema = z
  .object({})
  .refine((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return false;

    for (const key in value) {
      const valid = levelSchema.safeParse(value[key]).success;
      if (!valid) {
        console.error(
          `Validation failed for level ${key}:`,
          levelSchema.parse(value[key]),
        );
        return false;
      }
    }
    return true;
  }, "socket Invalid layer format")
  .prefault({});

export type CargoInfo = {
  name?: string;
  layer?: LayerType;
  locationId: string;
  type: string;
  isDropping: boolean;
};

const profiles$ = fromEventPattern(
  (next) => {
    io.on("cargo-info", next);
    return next;
  },
  (next) => {
    io.off("cargo-info", next);
  },
).pipe(
  switchMap((msg: unknown) => {
    if (typeof msg !== "object" || msg === null) {
      console.error("Invalid message format.");
      return from([undefined]);
    }

    const message = msg as { [key: string]: CargoInfo };

    if (message === null) {
      return from([undefined]);
    }

    return from([message]);
  }),
  distinctUntilChanged((prev, curr) => deepEqual(prev, curr)),
  // 資料沒變時 distinctUntilChanged 不會再發,晚訂閱的元件(例如貨物面板)
  // 會一直拿不到資料,所以要 replay 最新一筆
  shareReplay({ bufferSize: 1, refCount: true }),
);

const useCargoInfo = () => {
  const [cargoInfo, setCargoInfo] = useState<{
    [key: string]: CargoInfo;
  }>();

  useEffect(() => {
    const subscription = profiles$
      .pipe(distinctUntilChanged((prev, curr) => deepEqual(prev, curr)))
      .subscribe((filteredData) => {
        if (filteredData) {
          setCargoInfo(filteredData);
        }
      });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return cargoInfo;
};

export default useCargoInfo;

import { io } from "@/sockets/socketConnect";
import { useEffect, useState } from "react";
import {
  distinctUntilChanged,
  filter,
  from,
  fromEventPattern,
  share,
  switchMap,
} from "rxjs";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { deepEqual } from "@/utils/deepEqual";

const schema = () =>
  z.object({
    locations: z.array(
      z.object({
        locationId: z.string(),
        amrId: z.string(),
      }),
    ),
    roads: z.array(
      z.object({
        roadId: z.string(),
        amrId: z.string(),
      }),
    ),
  });

export const claimedResource$ = fromEventPattern(
  (next) => {
    io.on("claimed-resources", next);
    return next;
  },
  (next) => {
    io.off("claimed-resources", next);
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
  distinctUntilChanged((prev, curr) => deepEqual(prev, curr)),
  share(),
);

export const useClaimedRoads = () => {
  const [claimedRoads, setClaimedRoads] = useState<Map<string, string>>(
    new Map(),
  );

  useEffect(() => {
    const sub = claimedResource$.subscribe(({ roads }) => {
      setClaimedRoads(
        new Map(roads.map(({ roadId, amrId }) => [roadId, amrId])),
      );
    });

    return () => {
      sub.unsubscribe();
    };
  }, []);

  return claimedRoads;
};

export const useClaimedLocations = () => {
  const [claimedLocations, setClaimedLocations] = useState<Map<string, string>>(
    new Map(),
  );

  useEffect(() => {
    const sub = claimedResource$.subscribe(({ locations }) => {
      setClaimedLocations(
        new Map(locations.map(({ locationId, amrId }) => [locationId, amrId])),
      );
    });

    return () => {
      sub.unsubscribe();
    };
  }, []);

  return claimedLocations;
};

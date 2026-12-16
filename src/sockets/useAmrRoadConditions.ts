import { z } from "zod";
import {
  fromEventPattern,
  share,
  map,
  filter,
  distinctUntilChanged,
} from "rxjs";
import { useEffect, useState } from "react";
import { io } from "./socketConnect";
import { LayerType } from "@/api/type/useLocation";

export type Info = {
  areaId?: string;
  name?: string | null;
  isDropping?: boolean;
  layer?: LayerType[];
};

const schema = () =>
  z.looseObject({
    amrId: z.string(),
    status: z.string(),
  });

const getRoadConditions$ = fromEventPattern(
  (next) => {
    io.on("road-conditions", next);
    return next;
  },
  (next) => {
    io.off("road-conditions", next);
  },
).pipe(
  map((roadConditions) => {
    return schema().parse(roadConditions);
  }),
  share(),
);

const useRoadConditions = (amrId: string) => {
  const [roadConditions, setRoadConditions] = useState<string | null>("");

  useEffect(() => {
    const subscription = getRoadConditions$
      .pipe(
        filter((data) => {
          return data.amrId === amrId;
        }),
        map((data) => data.status),
        distinctUntilChanged((pre, cur) => {
          return cur === pre;
        }),
      )
      .subscribe((roadConditions) => {
        setRoadConditions(roadConditions);
      });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return roadConditions;
};

export default useRoadConditions;

import { z } from "zod";
import {
  from,
  fromEventPattern,
  share,
  switchMap,
  distinctUntilChanged,
} from "rxjs";
import { useEffect, useState } from "react";
import { io } from "./socketConnect";
import { Elevator_Info } from "@/types/peripheral";
import { deepEqual } from "@/utils/deepEqual";

const schema = z.object({
  isAlive: z.boolean(),
});

const profiles$ = fromEventPattern(
  (next) => {
    io.on("ecs-alive", next);
    return next;
  },
  (next) => {
    io.off("ecs-alive", next);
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
  distinctUntilChanged((prev, curr) => deepEqual(prev, curr)),
  share(),
);
const useEcsAlive = () => {
  const [ecsAlive, setEcsAlive] = useState<boolean>();

  useEffect(() => {
    const subscription = profiles$
      .pipe(distinctUntilChanged((prev, curr) => deepEqual(prev, curr)))
      .subscribe((filteredData) => {
        setEcsAlive(filteredData?.isAlive);
      });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return ecsAlive;
};

export default useEcsAlive;

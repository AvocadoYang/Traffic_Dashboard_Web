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
  amrId: z.string(),
  hasError: z.boolean(),
});

const profiles$ = fromEventPattern(
  (next) => {
    io.on("hasError", next);
    return next;
  },
  (next) => {
    io.off("hasError", next);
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
const useMiRHasError = () => {
  const [hasError, setHasError] = useState<boolean>();

  useEffect(() => {
    const subscription = profiles$
      .pipe(distinctUntilChanged((prev, curr) => deepEqual(prev, curr)))
      .subscribe((data) => {
        setHasError(data?.hasError);
      });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return hasError;
};

export default useMiRHasError;

import { filter, from, fromEventPattern, share, switchMap } from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";
import { z } from "zod";
import { useEffect, useState } from "react";

const schema = () => z.string();

const elevator$ = fromEventPattern(
  (next) => {
    io.on("barcode-signal", next);
    return next;
  },
  (next) => {
    io.off("barcode-signal", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema()
        .parseAsync(msg)
        .catch((err: z.ZodError) => {
          console.error(err.message);
          console.error("barcode socket schema mismatch: ", err.issues);
          return undefined;
        }),
    ),
  ),
  filter(isDefined),
  share(),
);

export const useBarcodeSignal = () => {
  const [bar, setBar] = useState<string>("");
  useEffect(() => {
    const sub = elevator$.subscribe((infos: string) => {
      setBar(infos);
    });
    return () => {
      sub.unsubscribe();
    };
  }, []);
  return bar;
};

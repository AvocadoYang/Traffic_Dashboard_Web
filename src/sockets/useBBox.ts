import { z } from "zod";
import { useEffect, useState } from "react";
import { filter, from, fromEventPattern, share, switchMap } from "rxjs";
import { io } from "./socketConnect";
import { isDefined } from "ts-extras";

const schema = z
  .array(
    z.object({
      amrId: z.string(),
      bbox: z.array(z.array(z.number())),
    }),
  )
  .optional();

export const bboxes$ = fromEventPattern(
  (next) => {
    io.on("amr-bbox", next);
    return;
  },
  (next) => {
    io.off("amr-bbox", next);
  },
).pipe(
  switchMap((msg) =>
    from(
      schema.parseAsync(msg as unknown[]).catch((err: z.ZodError) => {
        console.error(err.message);
        console.error("amr-profile socket schema mismatch: ", err.issues);
        return undefined;
      }),
    ),
  ),
  filter(isDefined),
  share(),
);

export const useAmrBBox = (amrId: string) => {
  const [bbox, setBBox] = useState<number[][]>([]);

  useEffect(() => {
    const amrBBox = bboxes$.subscribe((data) => {
      const amrBBox = data.filter((amr) => amr.amrId === amrId)[0];
      if (!amrBBox) return;
      setBBox(amrBBox.bbox);
    });

    return () => {
      amrBBox.unsubscribe();
    };
  }, [amrId]);

  return bbox;
};

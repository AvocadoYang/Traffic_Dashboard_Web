import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const getLoc = async () => {
  const { data } = await client.get<unknown>("api/setting/all-loc-only");

  const schema = () =>
    z.array(
      z.looseObject({
        id: z.string(),
        locationId: z.string(),
        areaType: z.string(),
        translateX: z.number(),
        translateY: z.number(),
        rotate: z.number(),
        scale: z.number(),
        flex_direction: z.string(),
        prepare_point: z
          .looseObject({
            id: z.string(),
            locationId: z.string(),
          })
          .nullable(),
      }),
    );

  return schema().parseAsync(data);
};

const useLoc = (locId: string | undefined) => {
  return useQuery({
    queryKey: ["loc-only", locId],
    queryFn: getLoc,
    select: (data) => {
      if (locId) {
        return data.find((location) => location.locationId === locId);
      }
      return data;
    },
  });
};

export type LocWithoutArr = {
  id: string;
  locationId: string;
  areaType: string;
  translateX: number;
  translateY: number;
  rotate: number;
  scale: number;
  flex_direction: string;
  prepare_point: {
    id: string;
    locationId: string;
  };
};

export default useLoc;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const chargeSchema = z
  .array(
    z.object({
      locationId: z.number(),
      x: z.number(),
      y: z.number(),
      translateX: z.number(),
      translateY: z.number(),
      rotate: z.number(),
      scale: z.number(),
      flex_direction: z.string(),
    }),
  )
  .optional();

const getCharges = async () => {
  const { data } = await client.get<unknown>("api/setting/all-charge-station");
  const validatedData = await chargeSchema.parseAsync(data);
  return validatedData;
};

const useAllChargeStation = () => {
  return useQuery({ queryKey: ["all-charge-station"], queryFn: getCharges });
};

export type SingleChargeStation = {
  locationId: number;
  x: number;
  y: number;
  translateX: number;
  translateY: number;
  rotate: number;
  scale: number;
};

export type AllChargeStationType = z.infer<typeof chargeSchema>;

export default useAllChargeStation;

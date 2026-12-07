import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      locationId: z.coerce.number(), // 後端給字串 ("10001"), 型別上要數字
      x: z.number(),
      y: z.number(),
      name: z.string().nullish(),
      areaType: z.string(),
      translateX: z.number(),
      translateY: z.number(),
      rotate: z.number(),
      scale: z.number(),
      flex_direction: z.string(),
    }),
  )
  .optional();

const getData = async (peripheralType: string | null) => {
  const { data } = await client.get<unknown>("api/peripherals/style", {
    params: peripheralType ? { peripheralType } : {},
  });
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const usePeripheralStyle = (peripheralType: string | null) => {
  return useQuery({
    queryKey: ["peripheral-style", peripheralType],
    queryFn: () => getData(peripheralType),
  });
};

export type PeripheralStyle = {
  locationId: number;
  areaType: string;
  x: number;
  y: number;
  translateX: number;
  translateY: number;
  rotate: number;
  scale: number;
};

export type AllPeripheralStyleType = z.infer<typeof schema>;

export default usePeripheralStyle;

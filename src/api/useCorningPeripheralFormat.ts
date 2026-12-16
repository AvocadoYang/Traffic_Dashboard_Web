import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  total: z.number(),
  payload: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().nullish(),
        description: z.string().nullish(),
        group: z.string().nullish(),
        status: z.number(),
        quantity: z.number(),
        peripheralNameDBId: z.string(),
        level: z.number(),
      }),
    )
    .optional(),
});

const getData = async (peripheralType: string | null) => {
  const { data } = await client.get<unknown>("api/peripherals/corning-format", {
    params: peripheralType ? { peripheralType } : {},
  });
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useCorningPeripheralFormat = (peripheralType: string | null) => {
  return useQuery({
    queryKey: ["peripheral-corning", peripheralType],
    queryFn: () => getData(peripheralType),
  });
};

export default useCorningPeripheralFormat;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      peripheralNameId: z.string(),
      locationId: z.string(),
      name: z.string().nullish(),
      description: z.string().nullish(),
      quantity: z.number().nullish(),
      group: z
        .array(
          z
            .object({
              id: z.string().nullish(),
              name: z.string().nullish(),
            })
            .prefault({}),
        )
        .nullish(),
      type: z.string(),
      level: z.number().nullish(),
    }),
  )
  .optional();

const getData = async () => {
  const { data } = await client.get<unknown>("api/peripherals/name-and-type");
  const parsed = await schema.parseAsync(data);
  return parsed;
};

const usePeripheralName = () => {
  return useQuery({
    queryKey: ["peripheral-name"],
    queryFn: getData,
  });
};

export default usePeripheralName;

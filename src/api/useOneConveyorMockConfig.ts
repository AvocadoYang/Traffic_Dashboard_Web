import { z } from "zod";
import client from "./axiosClient";
import { useQuery } from "@tanstack/react-query";

const getData = async (locationId: string) => {
  const { data } = await client.get<unknown>(
    "api/peripherals/mock-conveyor-config",
    {
      params: { locationId },
    },
  );

  const schema = () =>
    z.object({
      locationId: z.string(),
      isEnable: z.boolean(),
      isSpawnCargo: z.boolean(),
      spawnTimeMs: z.number(),
      activeShift: z.boolean(),
      shiftTimeMs: z.number(),
      shiftLocationId: z.string().nullish(),
    });

  return schema().parseAsync(data);
};

export const useOneConveyorMockConfig = (locationId: string) => {
  return useQuery({
    queryKey: ["mock-conveyor-config", locationId],
    queryFn: () => getData(locationId),
    enabled: !!locationId,
  });
};

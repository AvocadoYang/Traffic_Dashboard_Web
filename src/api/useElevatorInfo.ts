import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  name: z.string().nullish(), // use string().nullable() for nullable strings
  description: z.string().nullish(),
  disable: z.boolean().optional(),
  isManualMode: z.boolean().optional(),
  isRunning: z.boolean().optional(),
  hasCargoSignal: z.boolean().optional(),
  locationId: z.string(), // locationId is required
  forkHeight: z.number().optional(),
  cargo: z.array(z.unknown()).optional(), // Use array() for empty arrays
  status: z.number().optional(),
  elevatorDBId: z.string().optional(),
  loadMissionId: z.string().nullish(),
  offloadMissionId: z.string().nullish(),
  booker: z.string().nullish(),
  occupier: z.string().nullish(),
  loadPriority: z.number(),
  offloadPriority: z.number(),
});

const getData = async (locationId: string) => {
  const { data } = await client.get<unknown>(
    `api/setting/elevator-info?locationId=${locationId}`,
  );
  const result = await schema.parseAsync(data);
  return result;
};

const useElevatorInfo = (locationId: string) => {
  return useQuery({
    queryKey: ["elevator-info"],
    queryFn: () => getData(locationId),
  });
};

export default useElevatorInfo;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  locationId: z.string(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  group: z.string().nullish(),
  disable: z.boolean(),
  booker: z.string().nullish(),
  occupier: z.string().nullish(),
  currentStatus: z.object({}).nullable().prefault({}),
  ip: z.string().nullish(),
  port: z.number(),
});

const getData = async (locationId: string) => {
  const { data } = await client.get<unknown>(
    `api/peripherals/update-charge-station-config?locationId=${locationId}`,
  );
  const result = await schema.parseAsync(data);
  return result;
};

const useChargeStationConfig = (locationId: string) => {
  return useQuery({
    queryKey: ["peripheral-corning", locationId],
    queryFn: () => getData(locationId),
  });
};
export type ChargeMissionType = z.infer<typeof schema>;

export default useChargeStationConfig;

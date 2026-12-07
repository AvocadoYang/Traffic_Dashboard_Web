import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  name: z.string().nullish(), // use string().nullable() for nullable strings
  description: z.string().nullish(),
  disable: z.boolean().optional(),
  locationId: z.string(), // locationId is required
  cargo: z.array(z.unknown()).optional(), // Use array() for empty arrays
  status: z.number().optional(),
  stackDBId: z.string().optional(),
  loadMissionId: z.string().nullish(),
  offloadMissionId: z.string().nullish(),
  booker: z.string().nullish(),
  occupier: z.string().nullish(),
  loadPriority: z.number(),
  offloadPriority: z.number(),
});

const getData = async (locationId: string) => {
  const { data } = await client.get<unknown>(
    `api/setting/stack-info?locationId=${locationId}`,
  );
  const result = await schema.parseAsync(data);
  return result;
};

const useStackInfo = (locationId: string) => {
  return useQuery({
    queryKey: ["stack-info"],
    queryFn: () => getData(locationId),
  });
};

export default useStackInfo;

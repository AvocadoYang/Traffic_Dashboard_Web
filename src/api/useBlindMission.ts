import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string().nullish(),
      locationId: z.string(),
      bind_mission: z
        .object({
          id: z.string(),
          name: z.string().nullish(),
        })
        .nullable(),
    }),
  )
  .optional();

const getBlind = async () => {
  const { data } = await client.get<unknown>("api/setting/all-blind-mission");

  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useBlindMission = () => {
  return useQuery({ queryKey: ["all-blind-missions"], queryFn: getBlind });
};

export default useBlindMission;

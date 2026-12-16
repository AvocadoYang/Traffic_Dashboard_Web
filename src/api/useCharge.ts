import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    active: z.boolean().nullish(),

    aggressiveThreshold: z.number().nullish(),
    fullThreshold: z.number().nullish(),
    availableGetTaskThreshold: z.number().nullish(),
    passiveThreshold: z.number().nullish(),

    aggressiveTriggerDelayMin: z.number().nullish(),
    availableGetTaskTriggerDelayMin: z.number().nullish(),
    passiveTriggerDelayMin: z.number().nullish(),
    amr: z
      .array(
        z
          .object({
            fullName: z.string().optional(),
            id: z.string().optional(),
            isReal: z.boolean().optional(),
          })
          .prefault({}),
      )
      .nullish(),

    titleId: z.string().nullish(),
    title: z.string().nullish(),
  }),
);

const getData = async () => {
  const { data } = await client.get<unknown>("api/setting/all-charge-mission");
  const result = await schema.parseAsync(data);
  return result;
};

const useCharge = () => {
  return useQuery({
    queryKey: ["charge-mission"],
    queryFn: () => getData(),
  });
};
export type ChargeMissionType = z.infer<typeof schema>;

export default useCharge;

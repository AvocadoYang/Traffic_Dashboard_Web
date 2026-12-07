import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const getSchedule = async () => {
  const { data } = await client.get<unknown>("api/setting/all-schedule");

  const schema = () =>
    z
      .array(
        z.object({
          id: z.string(),
          active: z.boolean(),
          amrId: z.array(z.string()),
          schedule: z.string(),
          missionId: z.string(),
          missionName: z.string(),
        }),
      )
      .optional();

  return schema().parseAsync(data);
};

const useSchedule = () => {
  return useQuery({
    queryKey: ["all-schedule"],
    queryFn: () => {
      return getSchedule();
    },
  });
};

export default useSchedule;

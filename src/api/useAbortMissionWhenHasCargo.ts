import { z } from "zod";
import client from "./axiosClient";
import { useQuery } from "@tanstack/react-query";

const getData = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/abort-when-has-cargo-task",
  );

  const schema = () =>
    z.array(
      z.object({
        id: z.string(),
        amrId: z.array(z.string()),
        active: z.boolean(),
        taskName: z.string(),
        taskId: z.string(),
      }),
    );

  return schema().parseAsync(data);
};

export const useAbortMissionWhenHasCargo = () => {
  return useQuery({
    queryKey: ["abort-mission-when-has-cargo"],
    queryFn: getData,
  });
};

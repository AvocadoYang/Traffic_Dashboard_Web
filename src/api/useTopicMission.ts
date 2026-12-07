import { z } from "zod";
import client from "./axiosClient";
import { useQuery } from "@tanstack/react-query";

const getTopic = async () => {
  const { data } = await client.get<unknown>("api/setting/topic-task");

  const schema = () =>
    z.array(
      z.object({
        id: z.string(),
        amrId: z.array(z.string()),
        topicId: z.number(),
        active: z.boolean(),
        taskName: z.string(),
        taskId: z.string(),
      }),
    );

  return schema().parseAsync(data);
};

export const useTopicMission = () => {
  return useQuery({ queryKey: ["topic-task"], queryFn: getTopic });
};

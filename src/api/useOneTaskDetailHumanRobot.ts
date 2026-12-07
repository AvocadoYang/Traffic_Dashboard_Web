import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  id: z.string(),
  process_order: z.number(),
  disable: z.boolean(),

  operation: z
    .object({
      locationId: z.number().optional(),
      type: z.array(z.string()).optional(),
      control: z.array(z.string()).optional(),
      param: z
        .array(
          z
            .object({
              joint: z.string().optional(),
              value: z.number().optional(),
            })
            .prefault({}),
        )
        .optional(),
    })
    .prefault({}),
});

const getOneTask = async (key: string) => {
  const { data } = await client.post<unknown>(
    "api/setting/one-task-detail-human-robot",
    {
      key,
    },
  );
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useOneTaskDetailHumanRobot = (key: string) => {
  return useQuery({
    queryKey: ["one-task-detail-human-robot", key],
    queryFn: () => {
      return getOneTask(key);
    },
    enabled: !!key,
  });
};

export default useOneTaskDetailHumanRobot;

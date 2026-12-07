import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";
import { z } from "zod";

const robotActionSchema = z
  .array(
    z.object({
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
    }),
  )
  .optional();

const getRelateTask = async (key: string) => {
  const { data } = await client.post<unknown>(
    "api/setting/relative-task-human-robot",
    {
      key,
    },
  );
  const validatedData = await robotActionSchema.parseAsync(data);
  return validatedData;
};

const useTaskHumanRobot = (key: string) => {
  return useQuery({
    queryKey: ["all-relate-task-human-robot", key],
    queryFn: () => {
      return getRelateTask(key);
    },
    select: (data) => {
      if (!data) return [];
      const newData = [...data];
      return newData.sort(
        (a, b) => (a?.process_order || 0) - (b?.process_order || 0),
      );
    },
    staleTime: Infinity,
    refetchOnWindowFocus: "always",
    refetchInterval: 2000,
  });
};
export type TaskType = z.infer<typeof robotActionSchema>;

export default useTaskHumanRobot;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    full_name: z.string(),
    is_in_script: z.boolean(),
    load_speed: z.number(),
    offload_speed: z.number(),
    move_speed: z.number(),
    script_placement_location: z.string().nullish(),

    Robot_type: z.object({
      id: z.string(),
      name: z.string(),
    }),
  }),
);

const getRobot = async () => {
  const { data } = await client.get<unknown>("api/simulate/all-robot");

  return schema.parseAsync(data);
};

const useScriptRobot = () => {
  return useQuery({
    queryKey: ["script-robot"],
    queryFn: () => {
      return getRobot();
    },
  });
};

export type ScriptRobotType = z.infer<typeof schema>;

export default useScriptRobot;

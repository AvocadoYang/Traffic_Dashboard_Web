import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    value: z.string(),
    width: z.number(),
    height: z.number(),
    length: z.number(),
    // 模擬的 3D 回放照車型畫模型 (見 Fleet3D/vehicleModels); 舊後端沒有這幾個欄位
    model_3d: z.string().nullish().default(null),
    model_3d_yaw: z.number().optional().default(0),
    model_3d_file: z
      .object({ updated_at: z.string() })
      .nullable()
      .default(null),
  }),
);

const getRobot = async () => {
  const { data } = await client.get<unknown>("api/simulate/all-robot-type");

  return schema.parseAsync(data);
};

const useRobotType = () => {
  return useQuery({
    queryKey: ["robot-type"],
    queryFn: () => {
      return getRobot();
    },
  });
};

export type ScriptRobotType = z.infer<typeof schema>;

export default useRobotType;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      value: z.string(),
      length: z.number(),
      height: z.number(),
      width: z.number(),
      /** 3D 檢視用哪個模型 (null = 預設, 照車名); 舊後端沒有這幾個欄位 */
      model_3d: z.string().nullish().default(null),
      model_3d_yaw: z.number().optional().default(0),
      /** 上傳的模型 (檔案另外拿, 見 Fleet3D/vehicleModels) */
      model_3d_file: z
        .object({
          file_name: z.string(),
          size: z.number(),
          updated_at: z.string(),
        })
        .nullable()
        .default(null),
    }),
  )
  .optional();

const getAmrs = async () => {
  const { data } = await client.get<unknown>("api/setting/all-robot-type");
  const result = await schema.parseAsync(data);
  return result;
};

const useAMRsample = () => {
  return useQuery({ queryKey: ["amr-sample"], queryFn: getAmrs });
};
export type ASType = z.infer<typeof schema>;
export default useAMRsample;

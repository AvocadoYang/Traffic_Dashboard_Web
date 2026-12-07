import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const getBLCS = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/all-before-left-charge-station",
  );

  const schema = () =>
    z
      .array(
        z
          .object({
            id: z.string().optional(),
            active: z.boolean().optional(),
            amrId: z.array(z.string().optional()).optional(),
            // 這一筆只管哪些充電站; 空的 = 所有充電站 (舊後端不會給這一欄)
            stationLocationIds: z.array(z.string()).optional(),
            missionId: z.string().nullish(),
            name: z.string().nullish(),
          })
          .prefault({}),
      )
      .optional();

  return schema().parseAsync(data);
};

/** 進入充電站強制任務, 回來的形狀跟離開充電站強制任務一樣 */
const getBECS = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/all-before-enter-charge-station",
  );

  return z
    .array(
      z
        .object({
          id: z.string().optional(),
          active: z.boolean().optional(),
          amrId: z.array(z.string().optional()).optional(),
          stationLocationIds: z.array(z.string()).optional(),
          missionId: z.string().nullish(),
          name: z.string().nullish(),
        })
        .prefault({}),
    )
    .optional()
    .parseAsync(data);
};

export const useBECS = () => {
  return useQuery({
    queryKey: ["BECS"],
    queryFn: () => {
      return getBECS();
    },
  });
};

const useBLCS = () => {
  return useQuery({
    queryKey: ["BLCS"],
    queryFn: () => {
      return getBLCS();
    },
  });
};

export default useBLCS;

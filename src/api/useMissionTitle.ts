import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      mission_folder: z
        .object({
          id: z.string().optional(),
          name: z.string().optional(),
        })
        .nullable()
        .prefault({}),
      MissionTitleBridgeCategory: z.array(
        z.object({
          Category: z.object({
            id: z.string(),
            tagName: z.string(),
            color: z.string(),
          }),
        }),
      ),
    }),
  )
  .optional();

const getAllMissionTitle = async () => {
  const { data } = await client.get<unknown>("api/setting/all-mission-title");

  const parsed = await schema.parseAsync(data);
  return parsed;
};

export type MTType = z.infer<typeof schema>;

const useAllMissionTitles = () => {
  return useQuery({
    queryKey: ["all-mission-title"],
    queryFn: getAllMissionTitle,
  });
};

export default useAllMissionTitles;

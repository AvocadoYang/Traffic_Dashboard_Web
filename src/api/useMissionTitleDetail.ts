import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      robot_id: z.string(),
      MissionTitleBridgeCategory: z.array(
        z.object({
          id: z.string(),
          missionTitleId: z.string(),
          categoryId: z.string(),
          Category: z.object({
            id: z.string(),
            tagName: z.string(),
            color: z.string(),
          }),
        }),
      ),
      Robot_types: z.object({
        id: z.string(),
        name: z.string(),
        value: z.string(),
      }),

      mission_slice: z
        .array(
          z.object({
            id: z.string(),
            process_order: z.number(),
            disable: z.boolean(),
          }),
        )
        .optional(),
      mission_folder: z
        .object({
          id: z.string().nullish(),
          name: z.string().nullish(),
        })
        .nullable()
        .prefault({}),
    }),
  )
  .optional();

const getAllMissionTitle = async () => {
  const { data } = await client.get<unknown>(
    "api/setting/all-mission-title-detail",
  );

  const parsed = await schema.parseAsync(data);
  return parsed;
};

export type MTType = z.infer<typeof schema>;

const useAllMissionTitlesDetail = () => {
  return useQuery({
    queryKey: ["all-mission-title-detail"],
    queryFn: getAllMissionTitle,
  });
};

export default useAllMissionTitlesDetail;

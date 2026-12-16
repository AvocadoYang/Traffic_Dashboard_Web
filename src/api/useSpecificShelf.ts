import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const collectionSchema = z.object({
  name: z.string().nullish(),
  TitleBridgeLocs: z
    .array(
      z.object({
        missionType: z.string(),
        Title: z
          .object({
            id: z.string(),
            name: z.string(),
          })
          .nullable(),
      }),
    )
    .nullish(),

  Dir: z
    .object({
      id: z.string(),
      yaw: z.number(),
    })
    .nullable(),
});

const getCollection = async (locId: string) => {
  const { data } = await client.get<unknown>(
    `api/setting/specific-shelf?locId=${locId}`,
  );
  const validatedData = await collectionSchema.parseAsync(data);
  return validatedData;
};

const useSpecificShelf = (locId: string) => {
  return useQuery({
    queryKey: ["specific-shelf"],
    queryFn: () => {
      return getCollection(locId);
    },
    enabled: !!locId,
  });
};

export default useSpecificShelf;

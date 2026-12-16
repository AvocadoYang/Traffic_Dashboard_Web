import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import httpClient from "./axiosClient";

const schema = z.array(
  z
    .object({
      name: z.string().optional(),
      id: z.string().optional(),
      missionTitles: z
        .array(
          z
            .object({
              id: z.string().optional(),
            })
            .prefault({}),
        )
        .optional(),
    })
    .prefault({}),
);

const getFolder = async () => {
  const { data } = await httpClient.get<unknown>("api/setting/mission-folder");

  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useMissionFolder = () => {
  return useQuery({
    queryKey: ["mission-folder"],
    queryFn: getFolder,
  });
};

export default useMissionFolder;

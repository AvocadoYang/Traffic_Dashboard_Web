import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const getShelvesInfo = async () => {
  const { data } = await client.get<unknown>("api/missions/quick-mission");

  const schema = z.array(
    z.object({
      columnName: z.string().nullish(),
      level: z.number(),
      locationId: z.string(),
      hasCargo: z.boolean(),
    }),
  );

  // console.log(data)

  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useShelvesInfo = () => {
  return useQuery({ queryKey: ["t123est"], queryFn: getShelvesInfo });
};

export default useShelvesInfo;

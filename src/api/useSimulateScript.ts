import { z } from "zod";
import client from "./axiosClient";
import { useQuery } from "@tanstack/react-query";

const schema = z.object({
  id: z.string(),
  name: z.string(),
  isUsing: z.boolean(),
});

const getSim = async () => {
  const { data } = await client.get<unknown>("api/simulate/current-script");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useSimulateScript = () => {
  return useQuery({
    queryKey: ["simulate-script"],
    queryFn: () => {
      return getSim();
    },
  });
};

export default useSimulateScript;

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  isRegister: z.boolean(),
});

const getVerity = async (locationId: string) => {
  const { data } = await client.post<unknown>(
    "api/simulate/is-place-has-robot",
    {
      locationId,
    },
  );
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useSimulateScriptLocationHasRegister = (locationId: string) => {
  return useQuery({
    queryKey: ["is-place-has-robot", locationId],
    queryFn: () => {
      return getVerity(locationId);
    },
    enabled: !!locationId,
  });
};

export default useSimulateScriptLocationHasRegister;

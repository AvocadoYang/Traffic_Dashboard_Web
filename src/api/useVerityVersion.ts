import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import httpClient from "./axiosClient";

const versionSchema = z.object({
  version: z.string(),
});

const getVersion = async () => {
  const { data } = await httpClient.get<unknown>("api/test/version");

  const validatedData = await versionSchema.parseAsync(data);
  return validatedData;
};

const useVerityVersion = () => {
  return useQuery({
    queryKey: ["verity-version"],
    queryFn: getVersion,
    refetchInterval: 3000,
  });
};

export default useVerityVersion;

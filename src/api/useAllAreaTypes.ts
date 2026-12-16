import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.array(
  z.object({
    label: z.string(),
    value: z.string(),
  }),
);

const getData = async () => {
  const { data } = await client.get<unknown>("api/setting/all-area-type");
  const validatedData = await schema.parseAsync(data);
  return validatedData;
};

const useAllAreaTypes = () => {
  return useQuery({ queryKey: ["all-area-type"], queryFn: getData });
};

export default useAllAreaTypes;

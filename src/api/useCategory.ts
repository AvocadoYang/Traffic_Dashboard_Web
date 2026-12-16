import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const getCategory = async () => {
  const { data } = await client.get<unknown>("api/setting/all-category");

  const schema = () =>
    z
      .array(
        z.object({
          id: z.string(),
          tagName: z.string(),
          color: z.string(),
        }),
      )
      .optional();

  return schema().parseAsync(data);
};

const useCategory = () => {
  return useQuery({
    queryKey: ["all-category"],
    queryFn: () => {
      return getCategory();
    },
  });
};

export default useCategory;

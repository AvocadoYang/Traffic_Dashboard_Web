import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const shelfSchema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      shelf_style: z.string(),
      Height: z
        .array(
          z.object({
            id: z.string(),
            height: z.number(),
            shelfCategoryId: z.string(),
          }),
        )
        .optional(),
    }),
  )
  .optional();

const getShelfCategory = async () => {
  const { data } = await client.get<unknown>("api/setting/all-shelf-category");

  // console.log(data);
  const validatedData = await shelfSchema.parseAsync(data);
  return validatedData;
};

const useShelfCategory = () => {
  return useQuery({
    queryKey: ["all-shelf-category"],
    queryFn: getShelfCategory,
  });
};

type ShelfHeight = {
  id: string;
  height: number;
  shelfCategoryId: string;
};

export type ShelfCategoryWithoutList = {
  id: string;
  name: string;
  shelf_style: string;
  Height: ShelfHeight[] | undefined;
};

export type ShelfCategory = z.infer<typeof shelfSchema>;

export default useShelfCategory;

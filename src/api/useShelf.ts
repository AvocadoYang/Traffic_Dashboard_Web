import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const shelfSchema = z
  .array(
    z.object({
      id: z.string(),
      shelfCategoryId: z.string().nullish(),
      peripheral_station: z.object({
        source: z.object({
          id: z.string(),
          name: z.string().nullish(),
          region: z.string().nullish(),
          locationId: z.string(),
          areaType: z.string().optional(),
          dirId: z.string().nullish(),
        }),
      }),
      ShelfCategory: z
        .object({
          id: z.string(),
          name: z.string().optional(),
          shelf_style: z.string().optional().default("type_1"),
          Height: z
            .array(
              z.object({
                id: z.string(),
                height: z.number(),
                shelfCategoryId: z.string(),
              }),
            )
            .optional(),
        })
        .nullable(),
      ShelfConfig: z.array(
        z.object({
          id: z.string().optional(),
          name: z.string().nullish(),
          level: z.number(),
          disable: z.boolean(),
          cargo_limit: z.number(),
          hasCargo: z.boolean(),
          shelfId: z.string(),
          peripheral_name: z.object({
            id: z.string(),
            name: z.string().nullish(),
            description: z.string().nullish(),
            quantity: z.number().optional(),
            type: z.string(),
          }),
        }),
      ),
    }),
  )
  .optional();

const getShelves = async () => {
  const { data } = await client.get<unknown>("api/setting/all-shelf");
  const validatedData = await shelfSchema.parseAsync(data);
  return validatedData;
};

const useShelf = () => {
  return useQuery({ queryKey: ["shelf"], queryFn: getShelves });
};

export type ShelfType = z.infer<typeof shelfSchema>;

export default useShelf;

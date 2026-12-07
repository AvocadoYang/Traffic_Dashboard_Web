import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

const schema = z.object({
  id: z.string(),
  name: z.string(),
  MissionTitleBridgeCategory: z
    .array(
      z.object({
        Category: z.object({
          id: z.string(),
          tagName: z.string(),
          color: z.string(),
        }),
      }),
    )
    .optional(),
  Robot_types: z.object({
    id: z.string(),
    name: z.string(),
    value: z.string(),
  }),
});

const getById = async (id: string) => {
  const { data } = await client.get<unknown>(
    `api/setting/mission-title-by-id?id=${id}`,
  );

  const parsed = await schema.parseAsync(data);
  return parsed;
};

export type MTType = z.infer<typeof schema>;

/**
 * query key 必須帶 id。之前 key 是固定的 ["mission-title-by-id"],
 * 換一筆任務不會換 key,所以 React Query 直接回上一次的快取、不會重打;
 * v1 是靠「Modal 關掉就整個 unmount」每次重新掛載才剛好繞過,
 * 常駐掛載的元件(SettingV2 的 MissionMetaModal)就會一直拿到第一次的結果。
 * 另外 id 是空字串時不該發請求,後端會回一筆過不了 schema 的東西。
 */
const useMissionTitleById = (id: string) => {
  return useQuery({
    queryKey: ["mission-title-by-id", id],
    queryFn: () => {
      return getById(id);
    },
    enabled: !!id,
  });
};

export default useMissionTitleById;

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export interface MirIoModule {
  guid: string;
  url: string;
  name: string;
  type: string;
}

const schema = z.array(
  z.object({
    guid: z.string(),
    url: z.string().optional().default(""),
    name: z.string(),
    type: z.string().optional().default(""),
  }),
);

const getMirIoModules = async (amrId: string) => {
  const { data } = await client.get<unknown>("api/setting/mir-io-modules", {
    params: { amrId },
  });
  const result = await schema.parseAsync(data);
  return result as MirIoModule[];
};

// IO module 是車上的硬體設定（在 MiR 後台插拔模組或改名都會變），所以不留快取：
// staleTime 0 + 由 enabled 控制，下拉每次被打開都會重新向 MiR 問一次。上一次的
// 結果還留在 cache 裡，打開的瞬間先顯示舊的，新的回來再換掉。
const useMirIoModules = (amrId?: string, enabled = true) => {
  return useQuery({
    queryKey: ["mir-io-modules", amrId],
    queryFn: () => getMirIoModules(amrId ?? ""),
    enabled: !!amrId && enabled,
    retry: false,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
};

export default useMirIoModules;

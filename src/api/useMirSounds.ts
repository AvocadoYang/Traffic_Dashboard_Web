import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export interface MirSound {
  guid: string;
  name: string;
  url: string;
  /** "H:MM:SS"，小時沒有補零，MiR 不一定算得出來，可能是 "0:00:00" */
  length: string;
  /** 音檔存在車上的預設音量，不是 sound 動作播放時用的音量 */
  volume: number;
}

const schema = z.array(
  z.object({
    guid: z.string(),
    name: z.string().optional().default(""),
    url: z.string().optional().default(""),
    length: z.string().optional().default(""),
    volume: z.number().optional().default(0),
  }),
);

const getMirSounds = async (amrId: string) => {
  const { data } = await client.get<unknown>("api/setting/mir-sounds", {
    params: { amrId },
  });
  const result = await schema.parseAsync(data);
  return result as MirSound[];
};

// 跟 useMirIoModules 同一套:車上的音檔清單隨時會被上傳/刪除，所以不留快取，
// staleTime 0，由呼叫端在下拉打開時 refetch。
const useMirSounds = (amrId?: string, enabled = true) => {
  return useQuery({
    queryKey: ["mir-sounds", amrId],
    queryFn: () => getMirSounds(amrId ?? ""),
    enabled: !!amrId && enabled,
    retry: false,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
};

export default useMirSounds;

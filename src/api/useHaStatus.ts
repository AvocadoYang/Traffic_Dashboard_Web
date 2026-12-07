import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import api from "./axiosClient";

const connectivitySchema = z.object({
  ecs: z.boolean(),
  fleet: z.boolean(),
  ha: z.boolean(),
});

// 對方的狀態是對方 arbiter 每秒送過來的; 舊版 arbiter 沒有後面這三個欄位,
// status_known 是 false (連不到對方、或對方是舊版) 時 ecs / fleet / is_master / has_vip 都不能信
const peerSchema = connectivitySchema.extend({
  is_master: z.boolean().optional(),
  has_vip: z.boolean().optional(),
  status_known: z.boolean().optional(),
});

const schema = z.object({
  redundancy: z.boolean(),
  role: z.enum(["MASTER", "BACKUP"]),
  // false: arbiter 還沒告訴過交管角色 (開機後先當 BACKUP 不派車); 舊版後端沒有這個欄位
  roleKnown: z.boolean().optional().default(true),
  arbiter: z
    .object({
      is_master: z.boolean(),
      // 新版 arbiter 才有
      has_vip: z.boolean().optional(),
      vip: z.string().optional(),
      maintenance: z.boolean(),
      self: connectivitySchema,
      other: peerSchema,
    })
    .nullable()
    .default(null),
  arbiterError: z.string().nullish(),
  // VIP 跟角色對不上 (MASTER 沒有 VIP / BACKUP 拿著 VIP): since 是開始的時間, alarmed = 滿 10 秒,
  // 後端已經告警 (正常切換時 VIP 要幾秒才移過去, 那幾秒不算); 舊版後端沒有這個欄位
  vipMismatch: z
    .object({
      since: z.number().nullish().default(null),
      alarmed: z.boolean().optional().default(false),
    })
    .nullable()
    .default(null),
});

export type HaStatus = z.infer<typeof schema>;

const getHaStatus = async (): Promise<HaStatus> => {
  const { data } = await api.get<unknown>("/api/ha/status");
  return schema.parseAsync(data);
};

// HA 沒開的環境（REDUNDANCY: false）打這支 API 也只會拿到 { redundancy: false, role }，
// 不會出錯，所以不需要額外用 enabled 去擋，直接讓元件自己依 redundancy 決定要不要畫。
const useHaStatus = () =>
  useQuery({
    queryKey: ["ha-status"],
    queryFn: getHaStatus,
    refetchInterval: 3000,
  });

export default useHaStatus;

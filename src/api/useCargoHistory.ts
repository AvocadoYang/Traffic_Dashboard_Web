import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import client from "./axiosClient";

const historySchema = z.array(
  z.object({
    id: z.string(),
    cargo_id: z.string(),
    action: z.enum([
      "CREATED",
      "TRANSFER",
      "LOAD",
      "OFFLOAD",
      "SHIFTED",
      "UPDATED",
    ]),
    description: z.string().nullish(),
    actor: z.string().nullish(),
    timestamp: z.coerce.date(),
  }),
);

const customCargoMetadataSchema = z
  .object({
    id: z.string(),
    is_default: z.boolean(),
    custom_name: z.string(),
    format: z.unknown().nullish(),
  })
  .nullable();

const schema = z.array(
  z.object({
    id: z.string(),
    status: z.enum(["ON_AMR", "AT_LOCATION", "SHIFT", "PRE_SPAWN"]),
    metadata: z.unknown().nullish(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    register_robot_id: z.string().nullish(),
    shelfConfigId: z.string().nullish(),
    custom_cargo_metadata_id: z.string().nullish(),
    owner: z.string(),
    custom_id: z.string().nullish(),
    history: historySchema,
    custom_cargo_metadata: customCargoMetadataSchema,
  }),
);

export type CargoListData = z.infer<typeof schema>;

const getCargoHistory = async (page = 1, pageSize = 20, missionId?: string) => {
  const { data } = await client.get("api/cargo-history/history", {
    params: { page, pageSize, missionId: missionId || undefined },
  });

  return schema.parseAsync(data.data).then((validated) => ({
    data: validated,
    total: data.total,
  }));
};

const useCargoHistory = (
  page: number,
  pageSize: number,
  missionId?: string,
) => {
  return useQuery({
    queryKey: ["cargo-history", page, pageSize, missionId ?? ""],
    queryFn: () => getCargoHistory(page, pageSize, missionId),
  });
};

export default useCargoHistory;

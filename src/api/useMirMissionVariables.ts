import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export type MirMissionVariableValueType =
  "float" | "int" | "bool" | "string" | "location" | "mixed";

export interface MirMissionVariable {
  name: string;
  value_type: MirMissionVariableValueType;
  is_location: boolean;
}

const schema = z.looseObject({
  mission_title_id: z.string(),
  variables: z.array(
    z.looseObject({
      name: z.string(),
      value_type: z.string(),
      is_location: z.boolean(),
    }),
  ),
});

const getMirMissionVariables = async (amrId: string, missionName: string) => {
  const { data } = await client.get<unknown>(
    "api/setting/mir-mission-variables",
    { params: { amrId, missionName } },
  );
  const result = await schema.parseAsync(data);
  return result.variables as MirMissionVariable[];
};

// 每次都向 MiR 即時查，任務在 MiR 上被改過也能拿到最新的變數
const useMirMissionVariables = (amrId?: string, missionName?: string) => {
  return useQuery({
    queryKey: ["mir-mission-variables", amrId, missionName],
    queryFn: () => getMirMissionVariables(amrId ?? "", missionName ?? ""),
    enabled: !!amrId && !!missionName,
    retry: false,
    staleTime: 0,
  });
};

export default useMirMissionVariables;

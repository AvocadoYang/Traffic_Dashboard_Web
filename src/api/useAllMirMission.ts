import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

export interface MirMissionRobotStatus {
  guid: string;
  synced_at: string;
}

export interface MirMissionRow {
  name: string;
  robots: Record<string, MirMissionRobotStatus | null>;
}

// robots' value shape is dynamic per fleet, so it isn't given a fixed shape
// (stripUnknown would otherwise wipe out every key on an unshaped object)
const schema = z.array(
  z.looseObject({
    name: z.string(),
    robots: z.looseObject({}).prefault({}),
  }),
);

const getAllMirMission = async () => {
  const { data } = await client.get<unknown>("api/setting/all-mir-mission");
  return (await schema.parseAsync(data)) as MirMissionRow[];
};

const useAllMirMission = () => {
  return useQuery({ queryKey: ["all-mir-mission"], queryFn: getAllMirMission });
};

export default useAllMirMission;

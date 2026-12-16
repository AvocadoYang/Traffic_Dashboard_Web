import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import client from "./axiosClient";

// { [zoneId]: amrId[] } 一般 AMR 跟 MiR 的記錄後端已經合在一起
const schema = z.record(z.string(), z.array(z.string())).prefault({});

const getZoneOccupants = async () => {
  const { data } = await client.get<unknown>("api/map/zone-occupants");
  return (await schema.parseAsync(data)) as Record<string, string[]>;
};

/** 每個區域目前系統記錄在裡面的車; 只在 hover 卡片打開時輪詢 */
const useZoneOccupants = (enabled: boolean) => {
  return useQuery({
    queryKey: ["zone-occupants"],
    queryFn: getZoneOccupants,
    enabled,
    refetchInterval: enabled ? 1000 : false,
  });
};

export default useZoneOccupants;

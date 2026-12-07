import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import api from "./axiosClient";

const levelSchema = z
  .looseObject({
    levelName: z.string().nullish(),
    booked: z.boolean().nullish(),
    cargo_limit: z.number().optional(),
    disable: z.boolean().optional(),
    hasCargo: z.boolean().optional(),
  })
  .prefault({});

export const layerSchema = z
  .looseObject({})
  .refine((value) => {
    if (!value || Object.keys(value).length === 0) return true;

    if (typeof value !== "object" || Array.isArray(value)) return false;

    for (const key in value) {
      const levelValue = value[key];
      const valid = levelSchema.safeParse(levelValue).success;
      if (!valid) return false;
    }

    return true;
  }, "useLocationInvalid layer format")
  .prefault({});

const getLocations = async () => {
  const { data } = await api.get<unknown>("api/test/locations");
  const schema = () =>
    z.looseObject({
      chargingStations: z.array(
        z
          .looseObject({
            locationId: z.string().optional(),
            isInService: z.boolean().optional(),
            booker: z.string().nullish(),
            info: z
              .looseObject({
                responseTime: z.coerce.date().optional(),
                current: z
                  .looseObject({
                    AUTO_MODE: z.boolean().optional(),
                    COMPLETE: z.boolean().optional(),
                    FAULT: z.boolean().optional(),
                    PROCESS: z.boolean().optional(),
                    STANDBY: z.boolean().optional(),
                  })
                  .prefault({}),
                error: z
                  .looseObject({
                    MODULE_COMMUNICATION_FAILURE: z.boolean().optional(),
                    REVERSE_BATTERY_CONNECTION: z.boolean().optional(),
                    BATTERY_NOT_CONNECTED: z.boolean().optional(),
                    SHORT_CIRCUIT: z.boolean().optional(),
                    OVER_VOLTAGE: z.boolean().optional(),
                    OVER_CURRENT: z.boolean().optional(),
                    TOTAL_FAULT: z.boolean().optional(),
                  })
                  .prefault({}),
                other: z
                  .looseObject({
                    INFRARED_IN_PLACE: z.boolean().optional(),
                    COMPRESS: z.boolean().optional(),
                    SCALING_FAILURE: z.boolean().optional(),
                    REACH_OUT_CHARGE: z.boolean().optional(),
                    RETURNING: z.boolean().optional(),
                    IS_STRETCHING_OUT: z.boolean().optional(),
                    RESET: z.boolean().optional(),
                  })
                  .prefault({}),
              })
              .nullable()
              .prefault({}),
          })
          .prefault({}),
      ),
      cargoArea: z.array(
        z.looseObject({
          locationId: z.string().optional(),
          booker: z.string().nullish(),
          occupier: z.string().nullish(),
          layer: layerSchema.optional(),
          isDropping: z.boolean().optional(),
          lastUpdated: z.string(),
        }),
      ),
    });
  try {
    await schema().parseAsync(data);
  } catch (error) {
    console.log("use loaction has error");
    console.log(error);
    // 這邊如果有報錯 可以把require 改optional
  }
  const result = await schema().parseAsync(data);
  return result;
};
const useLocation = () => {
  return useQuery({
    queryKey: ["locations"],
    queryFn: getLocations,
    refetchInterval: 3000,
  });
};

export default useLocation;

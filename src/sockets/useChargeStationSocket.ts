import { z } from "zod";
import {
  from,
  fromEventPattern,
  share,
  switchMap,
  distinctUntilChanged,
  map,
} from "rxjs";
import { useEffect, useState } from "react";
import { io } from "./socketConnect";

const stateSchema = z
  .object({
    responseTime: z.coerce.date().nullish(),
    current: z
      .object({
        AUTO_MODE: z.boolean().nullish(),
        COMPLETE: z.boolean().nullish(),
        FAULT: z.boolean().nullish(),
        PROCESS: z.boolean().nullish(),
        STANDBY: z.boolean().nullish(),
      })
      .nullable()
      .prefault({}),
    error: z
      .object({
        MODULE_COMMUNICATION_FAILURE: z.boolean().nullish(),
        REVERSE_BATTERY_CONNECTION: z.boolean().nullish(),
        BATTERY_NOT_CONNECTED: z.boolean().nullish(),
        SHORT_CIRCUIT: z.boolean().nullish(),
        OVER_VOLTAGE: z.boolean().nullish(),
        OVER_CURRENT: z.boolean().nullish(),
        TOTAL_FAULT: z.boolean().nullish(),
      })
      .nullable()
      .prefault({}),
    other: z
      .object({
        INFRARED_IN_PLACE: z.boolean().nullish(),
        COMPRESS: z.boolean().nullish(),
        SCALING_FAILURE: z.boolean().nullish(),
        REACH_OUT_CHARGE: z.boolean().nullish(),
        RETURNING: z.boolean().nullish(),
        IS_STRETCHING_OUT: z.boolean().nullish(),
        RESET: z.boolean().nullish(),
      })
      .nullable()
      .prefault({}),
  })
  .nullable()
  .prefault({});

const schema = z.array(
  z.object({
    locationId: z.string(),
    name: z.string().nullish(),
    description: z.string().nullish(),
    group: z.string().nullish(),
    disable: z.boolean(),
    booker: z.string().nullish(),
    occupier: z.string().nullish(),
    isConnect: z.boolean().optional(),
    ip: z.string().nullish(),
    port: z.number(),
  }),
);

const profiles$ = fromEventPattern(
  (next) => {
    io.on("charge-station-config", next);
    return next;
  },
  (next) => {
    io.off("charge-station-config", next);
  },
).pipe(
  switchMap(async (msg: unknown) => {
    return msg as { [locationId: string]: Charge_Status_Info };
  }),
  // distinctUntilChanged(
  //   (prev, curr) => JSON.stringify(prev) === JSON.stringify(curr)
  // ),
  share(),
);

export type ChargeStationResponseObj = {
  responseTime: Date;
  current: {
    AUTO_MODE: boolean;
    COMPLETE: boolean;
    FAULT: boolean;
    PROCESS: boolean;
    STANDBY: boolean;
  };
  error: {
    MODULE_COMMUNICATION_FAILURE: boolean;
    REVERSE_BATTERY_CONNECTION: boolean;
    BATTERY_NOT_CONNECTED: boolean;
    SHORT_CIRCUIT: boolean;
    OVER_VOLTAGE: boolean;
    OVER_CURRENT: boolean;
    TOTAL_FAULT: boolean;
  };
  other: {
    INFRARED_IN_PLACE: boolean;
    COMPRESS: boolean;
    SCALING_FAILURE: boolean;
    REACH_OUT_CHARGE: boolean;
    RETURNING: boolean;
    IS_STRETCHING_OUT: boolean;
    RESET: boolean;
  };
};

export type Field = Map<string, boolean>;

export type Charge_Status_Info = {
  locationId: string;
  name: string;
  description: string;
  group: string;
  disable: boolean;
  /** 後端有送, 設定頁編輯用 */
  ip?: string | null;
  port?: number;
  booker: string;
  occupier: string;

  isMQTTConnect: boolean;
  isTCPConnect: boolean;
  isStationCodeAlive?: boolean;
  leastHeartbeatTime?: Date;

  stationId: string;
  barOut: string;

  amrIds: string[];
  nearPointLocationIds: string[];
};

const useChargeStationSocket = () => {
  const [data, setData] = useState<{
    [locationId: string]: Charge_Status_Info;
  }>({});

  useEffect(() => {
    const subscription = profiles$.subscribe((filteredData) => {
      if (filteredData) {
        setData(filteredData);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return data;
};

export default useChargeStationSocket;

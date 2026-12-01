import { DispatchReason } from "@/types/mission";
import { FC } from "react";
import { useTranslation } from "react-i18next";

export const dispatchReasonKeyMap = {
  [DispatchReason.USER_DISPATCH]: "user_dispatch",
  [DispatchReason.USER_QUICK]: "user_quick",
  [DispatchReason.USER_MOVE]: "user_move",
  [DispatchReason.USER_SPIN]: "user_spin",
  [DispatchReason.USER_REDISPATCH]: "user_redispatch",
  [DispatchReason.USER_CHARGE]: "user_charge",
  [DispatchReason.USER_CHARGE_RESET]: "user_charge_reset",
  [DispatchReason.USER_SCENARIO]: "user_scenario",
  [DispatchReason.USER_MIR_QUEUE]: "user_mir_queue",
  [DispatchReason.EXTERNAL_MOVE]: "external_move",
  [DispatchReason.EXTERNAL_API]: "external_api",
  [DispatchReason.EXTERNAL_SCHEDULE]: "external_schedule",
  [DispatchReason.BATTERY_LOW]: "battery_low",
  [DispatchReason.BATTERY_PASSIVE]: "battery_passive",
  [DispatchReason.MIR_BATTERY_LOW]: "mir_battery_low",
  [DispatchReason.CHARGE_SWAP]: "charge_swap",
  [DispatchReason.IDLE_RULE_MISSION]: "idle_rule_mission",
  [DispatchReason.IDLE_RULE_STANDBY]: "idle_rule_standby",
  [DispatchReason.IDLE_RULE_CHARGE]: "idle_rule_charge",
  [DispatchReason.SCHEDULE]: "schedule",
  [DispatchReason.SIGNAL_TRIGGER]: "signal_trigger",
  [DispatchReason.CYCLE]: "cycle",
  [DispatchReason.CONVEYOR]: "conveyor",
  [DispatchReason.TRANSFER_RULE]: "transfer_rule",
  [DispatchReason.VEHICLE_TOPIC]: "vehicle_topic",
  [DispatchReason.ELEVATOR]: "elevator",
  [DispatchReason.CANCEL_FOLLOWUP]: "cancel_followup",
  [DispatchReason.CANCEL_WITH_CARGO]: "cancel_with_cargo",
  [DispatchReason.SPLIT_OFFLOAD]: "split_offload",
  [DispatchReason.HA_RESUME]: "ha_resume",
  [DispatchReason.TRAFFIC_YIELD]: "traffic_yield",
  [DispatchReason.WORK_AREA_SUMMON]: "work_area_summon",
  [DispatchReason.WORK_AREA_EVICT]: "work_area_evict",
  [DispatchReason.PICK_STAGING]: "pick_staging",
  [DispatchReason.OFFLOAD_BACK_OFF]: "offload_back_off",
} as const satisfies Record<DispatchReason, string>;

/** 後端比畫面新時會有不認得的代碼 */
const I18nDispatchReason: FC<{ reason?: number | null }> = ({ reason }) => {
  const { t } = useTranslation();
  const key = dispatchReasonKeyMap[reason as DispatchReason];

  if (!key) return <>{t("dispatch_reason.unknown")}</>;

  return <>{t(`dispatch_reason.${key}`)}</>;
};

export default I18nDispatchReason;

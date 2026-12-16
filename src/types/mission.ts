export enum MissionPriority {
  TRIVIAL, //沒差最後再做
  NORMAL, //普通
  PIVOTAL, //特別優先
  CRITICAL, // 緊急
}

export enum MissionStatus {
  /**未指派 */
  PENDING,
  /**已指派 */
  ASSIGNED,
  /**執行中 */
  EXECUTING,
  /**已完成 */
  COMPLETED,
  /**刪除中 */
  ABORTING,
  /**已刪除 */
  CANCELED,
  /**等待位置: 目前沒有可取放貨的位置, 位置空出來後自動建立 (後端 YAML 開啟才會出現) */
  WAITING,
}

export type Reject_Mission = {
  [missionId: string]: {
    amrId: string;
    reason: string;
    /** FIX = 要有人處理才派得出去, WAIT = 排隊中 */
    level?: "FIX" | "WAIT";
  }[];
};

export enum CancelReason {
  NULL = 0, // 無原因
  OFFLINE = 5,
  CANCEL = 10, //
  FORCE_CANCEL_BY_USER = 11, // 使用者強至刪除任務

  CHARGE_STATION_OFFLINE = 200, // 充電站離線
  IPC_CHARGE_PANEL_OFF = 201, // IPC 充電面板關閉
  REJECT_BY_CHARGE_STATION = 202, // 被充電站拒絕
  NOT_COMPRESS = 203, // 未壓縮（未達要求）
  HAS_NEXT_MISSION = 204, // 已有下一個任務
  NOT_AT_CHARGE_STATION = 205, // 已有下一個任務
  CHARGE_STATION_TCP_ERROR = 206,
  CHARGE_STATION_MQTT_ERROR = 207,
  CHARGE_STATION_HEARTBEAT_ERROR = 208,
  CHARGE_STATION_AGV_NOT_DOCK_PRECISE = 209,
  // 充電站安全機制不伸充電桿 (跟後端 types/manager.ts 一樣)
  CHARGE_CAR_NOT_STILL = 212, // 伸桿前車沒停穩
  CHARGE_CAR_LOCK_NOT_CONFIRMED = 213, // 車端 amr-core 沒確認充電鎖
  CHARGE_START_REFUSED = 214, // 其他原因不伸桿
  // 取代 203, 203 只剩舊紀錄
  CHARGE_BAR_NOT_OUT = 215, // 桿一直沒伸出
  CHARGE_BAR_RETRACTED = 216, // 充電中桿收回, 還沒充飽
  CHARGE_BAR_UNKNOWN = 217, // 桿狀態無法判讀

  USER_ABORT = 210, // 使用者手動中止
  WCS_ABORT = 211, // 第三方刪除任務

  MOCK_DISCONNECTED = 221, // 模擬設備斷線
  AMR_DISCONNECTED = 222, // AMR 設備斷線
  ROSBRIDGE_DISCONNECTED = 223, // ROSBridge 設備斷線

  SIGNAL_WAIT_TIMEOUT = 240, // 任務步驟等訊號逾時, 步驟設定成逾時就取消任務

  TRAFFIC_YIELD_VOID = 250, // 交管讓路任務作廢: 車已經接了別的任務, 或排太久沒派出去

  AMR_CHARGE_HAS_PROBLEM = 1002, // AMR 充電有問題
}

/** 派任務的原因代碼; 跟後端 types/dispatchReason.ts 一致 */
export enum DispatchReason {
  USER_DISPATCH = 10,
  USER_QUICK = 11,
  USER_MOVE = 12,
  USER_SPIN = 13,
  USER_REDISPATCH = 14,
  USER_CHARGE = 15,
  USER_CHARGE_RESET = 16,
  USER_SCENARIO = 17,
  USER_MIR_QUEUE = 18,
  EXTERNAL_MOVE = 30,
  EXTERNAL_API = 31,
  EXTERNAL_SCHEDULE = 32,
  BATTERY_LOW = 50,
  BATTERY_PASSIVE = 51,
  MIR_BATTERY_LOW = 52,
  CHARGE_SWAP = 53,
  IDLE_RULE_MISSION = 60,
  IDLE_RULE_STANDBY = 61,
  IDLE_RULE_CHARGE = 62,
  SCHEDULE = 70,
  SIGNAL_TRIGGER = 71,
  CYCLE = 72,
  CONVEYOR = 73,
  TRANSFER_RULE = 74,
  VEHICLE_TOPIC = 75,
  ELEVATOR = 76,
  CANCEL_FOLLOWUP = 80,
  CANCEL_WITH_CARGO = 81,
  SPLIT_OFFLOAD = 82,
  HA_RESUME = 83,
  TRAFFIC_YIELD = 90,
  WORK_AREA_SUMMON = 91,
  WORK_AREA_EVICT = 92,
  PICK_STAGING = 93,
  OFFLOAD_BACK_OFF = 94,
}

import { FC, ReactNode, useState } from "react";
import { Alert, Checkbox, DatePicker, Modal, Radio, Segmented, Select } from "antd";
import dayjs, { Dayjs } from "dayjs";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import type { TrackRange } from "@/api/useTrackArchive";
import { waitedText } from "../WaitArrows3D";
import { EXPORT_SPEEDS, ExportJob, RangePreset, defaultPreset, defaultSpeed, presetRanges, waitNear } from "./exportJob";
import { canRecord } from "./recorder";
import type { WaitMark } from "./trafficAt";

const { RangePicker } = DatePicker;

const Fields = styled.div`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 14px 16px;
  margin-top: 16px;

  > .label {
    line-height: 24px;
    color: var(--c-text-secondary);
  }
  .desc {
    padding-left: 24px;
    margin-bottom: 6px;
    font-size: 12px;
    color: var(--c-text-secondary);
  }
  .ant-radio-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .time {
    color: var(--c-text-secondary);
    font-variant-numeric: tabular-nums;
  }
`;

/** 影片比這個久就提醒一下: 錄的時候要停在這個畫面 */
const LONG_VIDEO_MS = 5 * 60_000;

const timeText = ({ from, to }: TrackRange) => {
  const day = dayjs(from).isSame(to, "day") ? "HH:mm:ss" : "MM/DD HH:mm:ss";
  return `${dayjs(from).format(day)} ~ ${dayjs(to).format(day)}`;
};

/** 匯出回放: 選時間、要影片還是 log、影片的鏡頭和速度。開的時候才掛上來, 每次都從預設值開始 */
const ExportDialog: FC<{
  whole: TrackRange;
  /** 現在播到幾點 */
  at: number;
  marks: readonly WaitMark[];
  /** 選鏡頭 (跟畫面上的是同一組) */
  camera: ReactNode;
  onStart: (job: ExportJob) => void;
  onClose: () => void;
}> = ({ whole, at, marks, camera, onStart, onClose }) => {
  const { t } = useTranslation();
  // 開著的時候不跟著播放跑
  const [ranges] = useState(() => presetRanges(whole, at, waitNear(marks, at)));
  const [preset, setPreset] = useState<RangePreset | "custom">(() => defaultPreset(whole, ranges));
  const [custom, setCustom] = useState<TrackRange>(() => ranges.near ?? whole);
  const [recordable] = useState(canRecord);
  const [video, setVideo] = useState(recordable);
  const [logs, setLogs] = useState(true);
  const [pickedSpeed, setPickedSpeed] = useState<number | null>(null);
  const [height, setHeight] = useState(720);

  const range = (preset === "custom" ? custom : ranges[preset]) ?? whole;
  const speed = pickedSpeed ?? defaultSpeed(range);
  const length = (s: number) => (range.to - range.from) / s;
  const valid = range.to > range.from;

  const onCustom = (v: null | [Dayjs | null, Dayjs | null]) => {
    if (!v?.[0] || !v[1]) return;
    setCustom({ from: Math.max(whole.from, v[0].valueOf()), to: Math.min(whole.to, v[1].valueOf()) });
  };

  return (
    <Modal
      open
      title={t("fleet_replay.export_title")}
      onCancel={onClose}
      onOk={() => onStart({ ...range, video: video ? { speed, height } : null, logs })}
      okText={t("fleet_replay.export_start")}
      cancelText={t("fleet_replay.filming_cancel")}
      okButtonProps={{ disabled: !valid || (!video && !logs) }}
      width={560}
    >
      <Fields data-testid="replay-export-dialog">
        <div className="label">{t("fleet_replay.export_range")}</div>
        <div>
          <Radio.Group value={preset} onChange={(e) => setPreset(e.target.value)}>
            {(["wait", "near", "all"] as const).map((key) => {
              const r = ranges[key];
              return (
                r && (
                  <Radio key={key} value={key}>
                    {t(`fleet_replay.export_range_${key}`)} <span className="time">{timeText(r)}</span>
                  </Radio>
                )
              );
            })}
            <Radio value="custom">{t("fleet_replay.export_range_custom")}</Radio>
          </Radio.Group>
          {preset === "custom" && (
            <RangePicker
              showTime
              allowClear={false}
              value={[dayjs(custom.from), dayjs(custom.to)]}
              onChange={onCustom}
              disabledDate={(d) => d.isBefore(dayjs(whole.from).startOf("day")) || d.isAfter(dayjs(whole.to).endOf("day"))}
              status={valid ? undefined : "error"}
              style={{ marginTop: 6 }}
            />
          )}
        </div>

        <div className="label">{t("fleet_replay.export_content")}</div>
        <div>
          <Checkbox checked={video} disabled={!recordable} onChange={(e) => setVideo(e.target.checked)}>
            {t("fleet_replay.export_video")}
          </Checkbox>
          <div className="desc">{t(recordable ? "fleet_replay.export_video_desc" : "fleet_replay.record_unsupported")}</div>
          <Checkbox checked={logs} onChange={(e) => setLogs(e.target.checked)}>
            {t("fleet_replay.export_logs")}
          </Checkbox>
          <div className="desc">{t("fleet_replay.export_logs_desc")}</div>
        </div>

        {video && (
          <>
            <div className="label">{t("fleet_replay.export_camera")}</div>
            <div style={{ justifySelf: "start" }}>{camera}</div>
            <div className="label">{t("fleet_replay.export_speed")}</div>
            <div>
              <Select
                size="small"
                value={speed}
                onChange={setPickedSpeed}
                style={{ width: 220 }}
                options={EXPORT_SPEEDS.map((s) => ({ value: s, label: t("fleet_replay.export_speed_option", { speed: s, time: waitedText(length(s)) }) }))}
                data-testid="replay-export-speed"
              />
            </div>
            <div className="label">{t("fleet_replay.export_quality")}</div>
            <div>
              <Segmented
                size="small"
                value={height}
                onChange={setHeight}
                options={[
                  { value: 720, label: t("fleet_replay.export_quality_720") },
                  { value: 1080, label: t("fleet_replay.export_quality_1080") },
                ]}
              />
            </div>
          </>
        )}
      </Fields>
      {video && length(speed) > LONG_VIDEO_MS && (
        <Alert type="warning" showIcon style={{ marginTop: 12 }} message={t("fleet_replay.export_long", { time: waitedText(length(speed)) })} />
      )}
    </Modal>
  );
};

export default ExportDialog;

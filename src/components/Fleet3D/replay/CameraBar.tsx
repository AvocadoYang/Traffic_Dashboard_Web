import { FC } from "react";
import { Button, Segmented, Select, Tooltip } from "antd";
import { CarOutlined, ExpandOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import styled from "styled-components";

/**
 * 回放的鏡頭: 自動 (框住車, 有車在等就拉近)、自己拉、跟著一台車 (可以切駕駛視角)。
 * 播放時、錄影時都可以切換。
 */
export type ReplayCamera = { kind: "auto" } | { kind: "free" } | { kind: "follow"; amrId: string; drive: boolean };

const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  .ant-select {
    width: 170px;
  }
`;

const CameraBar: FC<{
  camera: ReplayCamera;
  onChange: (camera: ReplayCamera) => void;
  /** 可以跟的車 */
  amrIds: string[];
  /** 切到「跟車」時先跟哪一台 */
  suggested: string | null;
  /** 看整張地圖; 沒給就不放按鈕 */
  onWhole?: () => void;
}> = ({ camera, onChange, amrIds, suggested, onWhole }) => {
  const { t } = useTranslation();
  const pick = (kind: ReplayCamera["kind"]) => {
    if (kind !== "follow") return onChange({ kind });
    const amrId = suggested ?? amrIds[0];
    if (amrId) onChange({ kind, amrId, drive: false });
  };
  return (
    <Bar data-testid="replay-camera">
      {camera.kind === "follow" && (
        <>
          <Select
            size="small"
            value={camera.amrId}
            options={amrIds.map((id) => ({ value: id, label: id }))}
            onChange={(amrId) => onChange({ ...camera, amrId })}
            popupMatchSelectWidth={false}
            aria-label={t("fleet_replay.camera_follow")}
          />
          <Button
            size="small"
            type={camera.drive ? "primary" : "default"}
            icon={<CarOutlined />}
            onClick={() => onChange({ ...camera, drive: !camera.drive })}
            data-testid="replay-drive"
          >
            {t("fleet3d.info.drive_view")}
          </Button>
        </>
      )}
      <Tooltip title={t(`fleet_replay.camera_${camera.kind}_hint`)} placement="bottomRight">
        <Segmented<ReplayCamera["kind"]>
          size="small"
          value={camera.kind}
          onChange={pick}
          options={[
            { value: "auto", label: t("fleet_replay.camera_auto") },
            { value: "free", label: t("fleet_replay.camera_free") },
            { value: "follow", label: t("fleet_replay.camera_follow"), disabled: !amrIds.length },
          ]}
        />
      </Tooltip>
      {onWhole && (
        <Tooltip title={t("fleet_replay.camera_whole")} placement="bottomRight">
          <Button size="small" icon={<ExpandOutlined />} onClick={onWhole} aria-label={t("fleet_replay.camera_whole")} data-testid="replay-whole" />
        </Tooltip>
      )}
    </Bar>
  );
};

export default CameraBar;

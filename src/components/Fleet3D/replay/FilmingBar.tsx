import { FC, ReactNode } from "react";
import { Button, Progress } from "antd";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { waitedText } from "../WaitArrows3D";

const Bar = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  z-index: 6;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 10px 16px;
  background: var(--c-bg);
  border-bottom: 1px solid var(--c-border);
  color: var(--c-text);
  font-size: 13px;

  .live {
    display: flex;
    align-items: center;
    gap: 7px;
    font-weight: 600;
    white-space: nowrap;
  }
  .live i {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #f5222d;
  }
  .ant-progress {
    flex: 0 1 180px;
    margin: 0;
  }
  .left {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .hint {
    flex: 1 1 260px;
    font-size: 12px;
    color: var(--c-text-secondary);
  }
`;

/** 錄影時畫面上方那一條: 錄到哪、還要多久、切鏡頭、停止或取消 (不會錄進影片) */
const FilmingBar: FC<{ percent: number; leftMs: number; camera: ReactNode; onStop: () => void; onCancel: () => void }> = ({
  percent,
  leftMs,
  camera,
  onStop,
  onCancel,
}) => {
  const { t } = useTranslation();
  return (
    <Bar data-testid="replay-filming">
      <span className="live">
        <i />
        {t("fleet_replay.filming")}
      </span>
      <Progress percent={Math.round(percent)} size="small" />
      <span className="left">{t("fleet_replay.filming_left", { time: waitedText(leftMs) })}</span>
      <span className="hint">{t("fleet_replay.filming_hint")}</span>
      {camera}
      <Button size="small" type="primary" onClick={onStop} data-testid="replay-filming-stop">
        {t("fleet_replay.recording_stop")}
      </Button>
      <Button size="small" onClick={onCancel} data-testid="replay-filming-cancel">
        {t("fleet_replay.filming_cancel")}
      </Button>
    </Bar>
  );
};

export default FilmingBar;

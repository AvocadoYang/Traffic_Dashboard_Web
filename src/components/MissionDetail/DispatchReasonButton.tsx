import { FC, useState } from "react";
import { Popover, Spin, Typography } from "antd";
import { QuestionCircleOutlined } from "@ant-design/icons";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import useMissionDetail from "@/api/useMissionDetail";
import I18nDispatchReason from "@/i18n/I18nDispatchReason";
import DispatchReasonDetail from "./DispatchReasonDetail";

const Trigger = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  /* 平板用手指點, 上下留一點範圍 */
  padding: 4px 0;
  border: none;
  background: none;
  font-size: 12px;
  text-align: left;
  color: var(--c-header-accent);
  cursor: pointer;
`;

const Content = styled.div`
  width: min(360px, 80vw);
  max-height: 50vh;
  overflow-y: auto;
`;

/** 進行中任務列表用: 顯示原因分類, 點開才去讀詳細依據 */
const DispatchReasonButton: FC<{
  missionId: string;
  reason?: number | null;
}> = ({ missionId, reason }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, isPending: isLoading, isError } = useMissionDetail(
    open ? missionId : null,
  );

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      title={t("dispatch_reason.why")}
      content={
        <Content>
          {isError ? (
            <Typography.Text type="danger">
              {t("dispatch_reason.load_failed")}
            </Typography.Text>
          ) : isLoading ? (
            <Spin />
          ) : (
            <DispatchReasonDetail
              reason={data?.dispatch_reason}
              detail={data?.dispatch_detail}
            />
          )}
        </Content>
      }
    >
      <Trigger type="button" onClick={(e) => e.stopPropagation()}>
        <QuestionCircleOutlined />
        {reason ? (
          <I18nDispatchReason reason={reason} />
        ) : (
          t("dispatch_reason.title")
        )}
      </Trigger>
    </Popover>
  );
};

export default DispatchReasonButton;

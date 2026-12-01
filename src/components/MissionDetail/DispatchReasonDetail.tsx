import { FC } from "react";
import { Tag, Typography } from "antd";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import I18nDispatchReason from "@/i18n/I18nDispatchReason";

const { Text } = Typography;

export type DispatchDetail = {
  summary?: string;
  facts?: { label: string; value: string }[];
} | null;

const Summary = styled.p`
  margin: 8px 0;
  color: var(--c-text);
  font-weight: 600;
  overflow-wrap: anywhere;
`;

const Facts = styled.dl`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  margin: 0;
  font-size: 12px;

  dt {
    color: var(--c-text-muted);
  }

  dd {
    margin: 0;
    color: var(--c-text);
    overflow-wrap: anywhere;
  }
`;

/** 派發原因: 分類 (有翻譯) + 一句話 + 當下的依據 (後端記下的值) */
const DispatchReasonDetail: FC<{
  reason?: number | null;
  detail?: DispatchDetail;
}> = ({ reason, detail }) => {
  const { t } = useTranslation();

  if (!reason) {
    return <Text type="secondary">{t("dispatch_reason.not_recorded")}</Text>;
  }

  return (
    <div>
      <Tag color="blue">
        <I18nDispatchReason reason={reason} />
      </Tag>
      {detail?.summary && <Summary>{detail.summary}</Summary>}
      {!!detail?.facts?.length && (
        <Facts>
          {detail.facts.map((fact, i) => (
            <div key={i} style={{ display: "contents" }}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </Facts>
      )}
    </div>
  );
};

export default DispatchReasonDetail;

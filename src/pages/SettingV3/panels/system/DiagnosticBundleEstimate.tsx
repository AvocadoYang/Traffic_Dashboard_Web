import { FC } from "react";
import { Alert, Typography } from "antd";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { formatBytes } from "./diagnosticOptions";
import type useDiagnosticEstimate from "./useDiagnosticEstimate";

const { Text } = Typography;

const FileList = styled.ul`
  max-height: 140px;
  overflow-y: auto;
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 12px;
  overflow-wrap: anywhere;
`;

/** 下載前先說大小, 有收不完整的檔案就列出來, 不用下載完才發現 */
const DiagnosticBundleEstimate: FC<{
  estimate: ReturnType<typeof useDiagnosticEstimate>["data"];
  failed: boolean;
  custom: boolean;
}> = ({ estimate, failed, custom }) => {
  const { t } = useTranslation();

  if (failed) {
    return (
      <Alert
        type="warning"
        showIcon
        message={t(
          custom
            ? "diagnostic_bundle.estimate_failed_custom"
            : "diagnostic_bundle.estimate_failed",
        )}
      />
    );
  }
  if (!estimate) return null;

  const { truncated, skipped } = estimate;

  return (
    <div data-testid="diagnostic-estimate">
      <Text>
        {t("diagnostic_bundle.estimate", {
          size: formatBytes(estimate.collectedBytes),
          limit: formatBytes(estimate.maxBytes),
        })}
      </Text>
      {(truncated.length > 0 || skipped.length > 0) && (
        <Alert
          style={{ marginTop: 8 }}
          type="warning"
          showIcon
          message={t("diagnostic_bundle.over_limit")}
          description={
            <FileList>
              {truncated.map((f) => (
                <li key={f.file}>
                  {t("diagnostic_bundle.file_truncated", {
                    file: f.file,
                    size: formatBytes(f.originalBytes),
                    kept: formatBytes(f.keptBytes),
                  })}
                </li>
              ))}
              {skipped.map((f) => (
                <li key={f.file}>
                  {t("diagnostic_bundle.file_skipped", {
                    file: f.file,
                    size: formatBytes(f.bytes),
                  })}
                </li>
              ))}
            </FileList>
          }
        />
      )}
    </div>
  );
};

export default DiagnosticBundleEstimate;

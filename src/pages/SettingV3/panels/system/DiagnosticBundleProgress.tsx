import { FC } from "react";
import { Progress } from "antd";
import { useTranslation } from "react-i18next";
import type { BundleProgress } from "./diagnosticBundleDownload";

/** 階段文字 + 進度條; 全域提示和診斷包頁面共用。查資料庫時算不出 %, 只顯示文字。 */
const DiagnosticBundleProgress: FC<{ progress: BundleProgress | null }> = ({
  progress,
}) => {
  const { t } = useTranslation();
  const packing = progress?.phase === "packing";
  return (
    <div style={{ width: 260, textAlign: "left", fontSize: 13 }} data-testid="diagnostic-progress">
      <div>
        {packing
          ? t("diagnostic_bundle.packing")
          : progress
            ? t("diagnostic_bundle.collecting")
            : t("diagnostic_bundle.preparing")}
      </div>
      <Progress
        percent={packing ? progress.percent : 0}
        showInfo={packing}
        status="active"
        size="small"
      />
    </div>
  );
};

export default DiagnosticBundleProgress;

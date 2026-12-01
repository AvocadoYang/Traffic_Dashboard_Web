import { FC, useSyncExternalStore } from "react";
import { Select } from "antd";
import { DownloadOutlined, MedicineBoxOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import {
  Section,
  SectionTitle,
  Toolbar,
  SolidButton,
  Hint,
  Field,
  FieldLabel,
} from "@/pages/SettingV3/ui/primitives";
import {
  downloadDiagnosticBundle,
  getSnapshot,
  setHours,
  subscribe,
} from "./diagnosticBundleDownload";
import DiagnosticBundleProgress from "./DiagnosticBundleProgress";

/**
 * 診斷包: 後端把 log、任務、告警、斷線、設定變更紀錄、版本與健康狀況打包成 zip。
 * 用 POST (要登入, 也要有系統設定的修改權限, 下載會留在設定變更紀錄)。
 */
const DiagnosticBundleSection: FC = () => {
  const { t } = useTranslation();
  const { busy, hours, progress } = useSyncExternalStore(subscribe, getSnapshot);

  return (
    <Section data-testid="diagnostic-bundle-section">
      <SectionTitle>
        <MedicineBoxOutlined />
        {t("diagnostic_bundle.title")}
      </SectionTitle>

      <Hint>{t("diagnostic_bundle.hint")}</Hint>

      <Field>
        <FieldLabel>{t("diagnostic_bundle.range")}</FieldLabel>
        <Select
          style={{ width: 200 }}
          value={hours}
          onChange={setHours}
          disabled={busy}
          id="diagnostic-hours"
          options={[
            { value: 1, label: t("diagnostic_bundle.range_options.1") },
            { value: 24, label: t("diagnostic_bundle.range_options.24") },
            { value: 72, label: t("diagnostic_bundle.range_options.72") },
            { value: 168, label: t("diagnostic_bundle.range_options.168") },
          ]}
        />
      </Field>

      <Toolbar>
        <SolidButton
          onClick={() => void downloadDiagnosticBundle()}
          disabled={busy}
          data-testid="diagnostic-download"
        >
          <DownloadOutlined />
          {t("diagnostic_bundle.download")}
        </SolidButton>
      </Toolbar>

      {busy && <DiagnosticBundleProgress progress={progress} />}
    </Section>
  );
};

export default DiagnosticBundleSection;

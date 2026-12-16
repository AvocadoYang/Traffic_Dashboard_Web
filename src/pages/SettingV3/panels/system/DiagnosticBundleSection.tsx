import { FC, useSyncExternalStore } from "react";
import { Alert, Radio, Select } from "antd";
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
  BundleMode,
  downloadDiagnosticBundle,
  getSnapshot,
  setHours,
  setMode,
  subscribe,
} from "./diagnosticBundleDownload";
import DiagnosticBundleProgress from "./DiagnosticBundleProgress";
import DiagnosticBundlePicker from "./DiagnosticBundlePicker";
import DiagnosticBundleEstimate from "./DiagnosticBundleEstimate";
import useDiagnosticEstimate from "./useDiagnosticEstimate";

/**
 * 診斷包: 後端把 log、任務、告警、斷線、設定變更紀錄、版本與健康狀況打包成 zip。
 * 快速下載全部收 (預設); 自選內容可以依問題類型勾選。
 * 用 POST (要登入, 也要有系統設定的修改權限, 下載會留在設定變更紀錄)。
 */
const DiagnosticBundleSection: FC = () => {
  const { t } = useTranslation();
  const { busy, hours, mode, selection, progress } = useSyncExternalStore(
    subscribe,
    getSnapshot,
  );
  const custom = mode === "custom";
  const estimate = useDiagnosticEstimate(
    hours,
    custom ? selection.logs : undefined,
  );
  const nothingPicked =
    custom && selection.logs.length === 0 && selection.db.length === 0;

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

      <Radio.Group
        value={mode}
        disabled={busy}
        onChange={(e) => setMode(e.target.value as BundleMode)}
        data-testid="diagnostic-mode"
        options={[
          { value: "quick", label: t("diagnostic_bundle.mode_quick") },
          { value: "custom", label: t("diagnostic_bundle.mode_custom") },
        ]}
      />

      {custom && (
        <DiagnosticBundlePicker
          selection={selection}
          estimate={estimate.data}
          disabled={busy}
        />
      )}

      <DiagnosticBundleEstimate
        estimate={estimate.data}
        failed={estimate.isError}
        custom={custom}
      />

      {nothingPicked && (
        <Alert
          type="info"
          showIcon
          message={t("diagnostic_bundle.nothing_picked")}
        />
      )}

      <Toolbar>
        <SolidButton
          onClick={() => void downloadDiagnosticBundle()}
          disabled={busy || nothingPicked}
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

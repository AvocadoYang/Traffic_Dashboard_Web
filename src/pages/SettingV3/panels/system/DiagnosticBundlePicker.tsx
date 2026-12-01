import { FC } from "react";
import { Button, Checkbox, Flex } from "antd";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { FieldLabel, Hint } from "@/pages/SettingV3/ui/primitives";
import { setSelection } from "./diagnosticBundleDownload";
import {
  BundleSelection,
  DB_CATEGORIES,
  DbCategory,
  formatBytes,
  LOG_CATEGORIES,
  LogCategory,
  matchPreset,
  PresetKey,
  PRESETS,
} from "./diagnosticOptions";
import type useDiagnosticEstimate from "./useDiagnosticEstimate";

const Group = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 4px 16px;

  /* 平板用手指勾, 每一列留高一點 */
  .ant-checkbox-wrapper {
    min-height: 32px;
    align-items: center;
    margin-inline-start: 0;
  }
`;

const Size = styled.span`
  margin-left: 6px;
  font-size: 11px;
  color: var(--c-text-muted);
  white-space: nowrap;
`;

/** 自選內容: 依問題類型快速勾選, 或自己勾 */
const DiagnosticBundlePicker: FC<{
  selection: BundleSelection;
  estimate: ReturnType<typeof useDiagnosticEstimate>["data"];
  disabled: boolean;
}> = ({ selection, estimate, disabled }) => {
  const { t } = useTranslation();
  const active = matchPreset(selection);

  const toggle = <T extends string>(list: T[], value: T, on: boolean) =>
    on ? [...list, value] : list.filter((v) => v !== value);

  return (
    <Flex vertical gap={12} data-testid="diagnostic-picker">
      <div>
        <FieldLabel>{t("diagnostic_bundle.presets")}</FieldLabel>
        <Flex gap={8} wrap style={{ marginTop: 6 }}>
          {(Object.keys(PRESETS) as PresetKey[]).map((key) => (
            <Button
              key={key}
              type={active === key ? "primary" : "default"}
              disabled={disabled}
              onClick={() =>
                setSelection({
                  logs: [...PRESETS[key].logs],
                  db: [...PRESETS[key].db],
                })
              }
            >
              {t(`diagnostic_bundle.preset.${key}`)}
            </Button>
          ))}
          <Button
            type="link"
            disabled={disabled}
            onClick={() =>
              setSelection({
                logs: [...LOG_CATEGORIES],
                db: [...DB_CATEGORIES],
              })
            }
          >
            {t("diagnostic_bundle.select_all")}
          </Button>
          <Button
            type="link"
            disabled={disabled}
            onClick={() => setSelection({ logs: [], db: [] })}
          >
            {t("diagnostic_bundle.select_none")}
          </Button>
        </Flex>
      </div>

      <div>
        <FieldLabel>{t("diagnostic_bundle.logs")}</FieldLabel>
        <Group style={{ marginTop: 6 }}>
          {LOG_CATEGORIES.map((id: LogCategory) => {
            const size = estimate?.categories.find((c) => c.id === id);
            return (
              <Checkbox
                key={id}
                disabled={disabled}
                checked={selection.logs.includes(id)}
                onChange={(e) =>
                  setSelection({
                    ...selection,
                    logs: toggle(selection.logs, id, e.target.checked),
                  })
                }
              >
                {t(`diagnostic_bundle.log_category.${id}`)}
                {size && <Size>{formatBytes(size.bytes)}</Size>}
              </Checkbox>
            );
          })}
        </Group>
      </div>

      <div>
        <FieldLabel>{t("diagnostic_bundle.records")}</FieldLabel>
        <Group style={{ marginTop: 6 }}>
          {DB_CATEGORIES.map((id: DbCategory) => (
            <Checkbox
              key={id}
              disabled={disabled}
              checked={selection.db.includes(id)}
              onChange={(e) =>
                setSelection({
                  ...selection,
                  db: toggle(selection.db, id, e.target.checked),
                })
              }
            >
              {t(`diagnostic_bundle.db_category.${id}`)}
            </Checkbox>
          ))}
        </Group>
      </div>

      <Hint>{t("diagnostic_bundle.always_included")}</Hint>
    </Flex>
  );
};

export default DiagnosticBundlePicker;

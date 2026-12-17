import { Modal, message } from "antd";
import { usePermission } from "@/utils/permissions";
import {
  CloudServerOutlined,
  CrownOutlined,
  ExclamationCircleFilled,
  SyncOutlined,
  WarningFilled,
  WarningOutlined,
} from "@ant-design/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import styled, { css } from "styled-components";
import client from "@/api/axiosClient";
import useHaStatus, { type HaStatus } from "@/api/useHaStatus";
import { errorHandler } from "@/utils/utils";
import { ErrorResponse } from "@/utils/globalType";

/*
 * 跟標題列其他控制項 (Header.tsx 的 controlBox / 使用者選單) 同一套語言:
 * 方角、髮絲框、小字寬字距大寫, 狀態只用一顆色點 / 細色條表示, 不用 antd 的整塊色底 Tag / Alert。
 * 彈出面板也自己畫 (不用 antd Popover), 外觀才會跟使用者選單一致。
 */

type Tone = "ok" | "idle" | "warning" | "error";

// 色點 / 色條的顏色; 字用 *-text (淺色主題加深過的版本)
const toneColor: Record<Tone, string> = {
  ok: "var(--c-success)",
  idle: "var(--c-text-muted)",
  warning: "var(--c-warning)",
  error: "var(--c-danger)",
};
const toneText: Record<Tone, string> = {
  ok: "var(--c-success-text)",
  idle: "var(--c-text-secondary)",
  warning: "var(--c-warning-text)",
  error: "var(--c-danger)",
};
const toneSoft: Record<Tone, string> = {
  ok: "var(--c-success-soft)",
  idle: "var(--c-bg-subtle)",
  warning: "var(--c-warning-soft)",
  error: "var(--c-danger-soft)",
};

const Wrap = styled.div`
  position: relative;
  display: inline-flex;
  font-family: var(--font-ui);

  & * {
    font-family: inherit;
  }
`;

const Trigger = styled.button<{ $tone: Tone; $open: boolean }>`
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: var(--control-height);
  padding: 0 var(--control-padding-x);
  background: ${({ $tone, $open }) =>
    $tone === "error" || $tone === "warning"
      ? toneSoft[$tone]
      : $open
        ? "var(--c-header-accent-soft)"
        : "var(--c-bg)"};
  border: 1px solid
    ${({ $tone, $open }) =>
      $tone === "error" || $tone === "warning"
        ? toneColor[$tone]
        : $open
          ? "var(--c-header-accent)"
          : "var(--c-header-border)"};
  color: ${({ $tone }) =>
    $tone === "error" || $tone === "warning"
      ? toneText[$tone]
      : "var(--c-header-text)"};
  font-size: var(--font-xs);
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;

  .anticon {
    font-size: var(--icon-size);
  }

  &:hover {
    border-color: ${({ $tone }) =>
      $tone === "error" || $tone === "warning"
        ? toneColor[$tone]
        : "var(--c-header-accent)"};
    color: ${({ $tone }) =>
      $tone === "error" || $tone === "warning"
        ? toneText[$tone]
        : "var(--c-header-accent)"};
  }

  &:focus-visible {
    outline: 2px solid var(--c-header-accent);
    outline-offset: 2px;
  }
`;

const Dot = styled.span<{ $tone: Tone }>`
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $tone }) => toneColor[$tone]};
  /* 外圈一層同色淡光, 小點在深色主題上才看得出顏色 */
  box-shadow: 0 0 0 3px
    color-mix(in srgb, ${({ $tone }) => toneColor[$tone]} 18%, transparent);
`;

const CountChip = styled.span<{ $tone: Tone }>`
  min-width: 16px;
  padding: 2px 4px;
  margin-right: -2px;
  font-size: 10px;
  letter-spacing: 0;
  text-align: center;
  color: var(--c-on-accent);
  background: ${({ $tone }) => toneColor[$tone]};
`;

const Panel = styled.div<{ $compact?: boolean }>`
  position: absolute;
  z-index: 1050;
  top: calc(100% + 8px);
  right: 0;
  box-sizing: border-box;
  /* 手機上整個面板要塞得進螢幕 */
  width: min(340px, calc(100vw - 24px));
  background: var(--c-bg);
  background-image: var(--panel-sheen);
  border: 1px solid var(--c-border-strong);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
  color: var(--c-text);
  text-align: left;
  cursor: default;

  /* 手機版: 按鈕旁邊還有選單鍵, 靠按鈕右緣展開會超出螢幕左邊, 改成貼著 header 下緣左右各留 12px */
  ${({ $compact }) =>
    $compact &&
    css`
      position: fixed;
      top: calc(var(--header-height) + 6px);
      left: 12px;
      right: 12px;
      width: auto;
      max-width: 420px;
      margin-left: auto;
      max-height: calc(100vh - var(--header-height) - 24px);
      overflow-y: auto;
    `}
`;

const PanelHead = styled.div`
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--c-border);
`;

// 小的寬體英文眉標 + 一小段指示線 (精品主題是品牌紅), 跟首頁側欄標題同一套
const Eyebrow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
  font-size: 10px;
  font-weight: 600;
  font-stretch: 125%;
  line-height: 1;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--c-text-muted);

  &::after {
    content: "";
    width: 22px;
    height: 1px;
    background: var(--nav-indicator);
  }
`;

const HeadRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const HeadTitle = styled.div`
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.06em;
`;

const RoleMark = styled.span<{ $tone: Tone }>`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: var(--font-xs);
  font-weight: 700;
  letter-spacing: 0.18em;
  color: ${({ $tone }) => toneText[$tone]};
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 16px 16px;
`;

const Issues = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const IssueRow = styled.div<{ $tone: Tone }>`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 18px;
  color: var(--c-text);
  background: ${({ $tone }) => toneSoft[$tone]};
  /* 左邊一條細色條, 不用整塊框 */
  box-shadow: inset 2px 0 0 ${({ $tone }) => toneColor[$tone]};

  .anticon {
    flex-shrink: 0;
    margin-top: 3px;
    font-size: 12px;
    color: ${({ $tone }) => toneColor[$tone]};
  }
`;

const Section = styled.div`
  display: grid;
  /* 兩區的標籤欄寬度固定, 值才會上下對齊 */
  grid-template-columns: 88px 1fr;
  column-gap: 12px;
  row-gap: 7px;
  font-size: 12px;
  line-height: 18px;
`;

const SectionTitle = styled.div`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 3px;
  font-size: var(--font-xs);
  font-weight: 600;
  letter-spacing: 0.14em;
  color: var(--c-text-secondary);

  /* 標題後面一條髮絲線拉到底 */
  &::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--c-border);
  }
`;

const Label = styled.span`
  color: var(--c-text-muted);
  white-space: nowrap;
`;

const Value = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--c-text);
  overflow-wrap: anywhere;
`;

const Mono = styled.span`
  font-family: var(--font-num), ui-monospace, monospace !important;
  font-size: 11px;
  color: var(--c-text-muted);
`;

const RoleValue = styled.span`
  font-weight: 600;
  letter-spacing: 0.12em;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--c-border);
`;

const btnBase = css`
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px;
  font-size: var(--font-xs);
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.12em;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s,
    opacity 0.15s;

  .anticon {
    font-size: 12px;
  }

  &:focus-visible {
    outline: 2px solid var(--c-header-accent);
    outline-offset: 2px;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
`;

const ActionButton = styled.button<{ $variant: "primary" | "ghost" | "danger" }>`
  ${btnBase}
  ${({ $variant }) =>
    $variant === "primary"
      ? css`
          background: var(--c-accent);
          border: 1px solid var(--c-accent);
          color: var(--c-on-accent);
          &:hover:not(:disabled) {
            background: var(--c-accent-hover);
            border-color: var(--c-accent-hover);
          }
        `
      : $variant === "danger"
        ? css`
            background: transparent;
            border: 1px solid var(--c-danger);
            color: var(--c-danger);
            &:hover:not(:disabled) {
              background: var(--c-danger-soft);
            }
          `
        : css`
            background: transparent;
            border: 1px solid var(--c-border-strong);
            color: var(--c-text);
            &:hover:not(:disabled) {
              border-color: var(--c-header-accent);
              color: var(--c-header-accent);
            }
          `}
`;

/** 點面板以外的地方或按 Esc 就關起來 (同 Header 的使用者選單) */
const useDismiss = (open: boolean, onClose: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
};

type Issue = { level: "error" | "warning"; text: string };

const roleName = (master: boolean) => (master ? "MASTER" : "BACKUP");

// 畫面上要提醒的事, 由重到輕
const issuesOf = (data: HaStatus, t: TFunction): Issue[] => {
  const arb = data.arbiter;
  if (!arb) {
    return [
      {
        level: "error",
        text: `${data.arbiterError || t("ha.arbiter_unreachable")}${t("ha.arbiter_unreachable_hint")}`,
      },
    ];
  }

  const issues: Issue[] = [];
  const other = arb.other;
  const peerKnown = other.ha && other.status_known === true;

  if (!data.roleKnown) {
    issues.push({ level: "warning", text: t("ha.role_unknown_hint") });
  } else if (arb.is_master !== (data.role === "MASTER")) {
    issues.push({
      level: "error",
      text: t("ha.role_mismatch", {
        mc: data.role,
        arbiter: roleName(arb.is_master),
      }),
    });
  }

  if (peerKnown && arb.is_master && other.is_master) {
    issues.push({ level: "error", text: t("ha.dual_master") });
  }
  if (peerKnown && !arb.is_master && other.is_master === false) {
    issues.push({ level: "warning", text: t("ha.no_master") });
  }
  // BACKUP 不接車子的註冊, VIP 跟角色對不上 = 車子連不上 MASTER; 切換時 VIP 要幾秒才移過去,
  // 持續 10 秒 (後端已告警) 才算錯誤
  const vipLevel = data.vipMismatch?.alarmed ? "error" : "warning";
  if (arb.is_master && arb.has_vip === false) {
    issues.push({ level: vipLevel, text: t("ha.master_without_vip") });
  }
  if (!arb.is_master && arb.has_vip === true) {
    issues.push({ level: vipLevel, text: t("ha.backup_with_vip") });
  }
  if (!other.ha) {
    issues.push({ level: "warning", text: t("ha.peer_down") });
  } else if (peerKnown && !other.fleet) {
    issues.push({ level: "warning", text: t("ha.peer_fleet_down") });
  }
  if (arb.maintenance) {
    issues.push({ level: "warning", text: t("ha.maintenance") });
  }
  return issues;
};

const takeOver = (role: "MASTER" | "BACKUP") =>
  client.post("/api/ha/take-over", { role });

/** BACKUP 從 MASTER 同步設定、儲位與電梯 (告警、任務平常就有同步, 不動) 的結果 */
type SyncFromMasterResult = {
  totals: { create: number; update: number; remove: number };
  cargo: { synced: number; shifted: number; staleMaster: unknown[] };
  needRestart: boolean;
};

const syncFromMaster = () =>
  client.post<SyncFromMasterResult>("/api/ha/sync/from-master");

/**
 * HA 主備狀態: header 上一直看得到的角色標籤, 點開是兩台的狀態、要注意的事
 * 和接手 / 釋放 / 同步的按鈕。沒開 REDUNDANCY 的案場不畫。
 * compact: 手機版 header 放不下文字, 只顯示圖示 (顏色一樣代表狀態)
 */
const HaStatusWidget: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const [messageApi, contextHolder] = message.useMessage();
  const queryClient = useQueryClient();
  const { data } = useHaStatus();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const wrapRef = useDismiss(open, close);
  const { t } = useTranslation();
  const can = usePermission();

  const takeOverMutation = useMutation({
    mutationFn: takeOver,
    onSuccess: (res) => {
      const { role, peerNotified, peerNotifyError } = res.data as {
        role: "MASTER" | "BACKUP";
        peerNotified?: boolean;
        peerNotifyError?: string;
      };

      // peerNotified 只有在切成 MASTER 時才有意義（arbiter 只有升級時才會
      // 去通知對方降級）；如果通知失敗，代表對方可能還沒被降級成 BACKUP，
      // 要提醒操作者自己去確認，不然可能會兩邊同時是 MASTER。
      if (role === "MASTER" && peerNotified === false) {
        messageApi.warning(
          t("ha.take_over_peer_notify_failed", {
            reason: peerNotifyError || t("ha.unknown_reason"),
          }),
          8,
        );
      } else {
        messageApi.success(t("ha.switch_sent"));
      }
      queryClient.invalidateQueries({ queryKey: ["ha-status"] });
    },
    onError: (e: ErrorResponse) => errorHandler(e, messageApi),
  });

  const syncMutation = useMutation({
    mutationFn: syncFromMaster,
    onSuccess: ({ data: r }) => {
      Modal.success({
        title: t("ha.sync_done"),
        content: (
          <>
            <p>
              {t("ha.sync_done_detail", {
                create: r.totals.create,
                update: r.totals.update,
                remove: r.totals.remove,
                cargo: r.cargo.synced,
                shifted: r.cargo.shifted,
              })}
            </p>
            {r.cargo.staleMaster.length > 0 && (
              <p>{t("ha.sync_stale_master", { count: r.cargo.staleMaster.length })}</p>
            )}
            {r.needRestart && <p>{t("ha.sync_need_restart")}</p>}
          </>
        ),
      });
    },
    onError: (e: ErrorResponse) => errorHandler(e, messageApi),
  });

  // 沒開 REDUNDANCY 或還沒拿到資料就先不畫，避免沒用到 HA 的場站也在 header 看到這塊
  if (!data?.redundancy) return null;

  const arb = data.arbiter;
  const isMaster = data.role === "MASTER";
  const issues = issuesOf(data, t);
  const worst = issues.some((i) => i.level === "error")
    ? "error"
    : issues.length > 0
      ? "warning"
      : null;
  const peerKnown = !!arb && arb.other.ha && arb.other.status_known === true;
  // 沒有 ECS 的案場兩邊永遠是 false, 不顯示這一列
  const showEcs = !!arb && (arb.self.ecs || arb.other.ecs);

  const tagLabel = data.roleKnown ? data.role : t("ha.role_unknown");
  // 標籤 / 色點: 有問題看最嚴重的, 沒問題時 MASTER 綠、BACKUP 中性灰
  const roleTone: Tone = !data.roleKnown ? "warning" : isMaster ? "ok" : "idle";
  const tagTone: Tone = worst ?? roleTone;
  const tagIcon = worst ? (
    <WarningOutlined />
  ) : isMaster ? (
    <CrownOutlined />
  ) : (
    <CloudServerOutlined />
  );

  const status = (tone: Tone, text: string) => (
    <Value>
      <Dot $tone={tone} />
      {text}
    </Value>
  );
  const ok = (text: string) => status("ok", text);
  const bad = (text: string) => status("error", text);
  const idle = (text: string) => status("idle", text);
  const unknown = idle(t("ha.unknown"));

  const confirmTakeOver = () => {
    setOpen(false);
    const peerReachable = !!arb && arb.other.ha;
    Modal.confirm({
      title: t("ha.confirm_take_over_title"),
      icon: <WarningOutlined />,
      content: (
        <div>
          <p>
            {peerReachable
              ? t("ha.take_over_peer_alive")
              : t("ha.take_over_peer_unreachable")}
          </p>
          <p>{t("ha.take_over_warn_2")}</p>
          <p>{t("ha.take_over_missions")}</p>
        </div>
      ),
      okText: t("ha.take_over"),
      cancelText: t("utils.cancel"),
      onOk: () => takeOverMutation.mutate("MASTER"),
    });
  };

  const confirmRelease = () => {
    setOpen(false);
    Modal.confirm({
      title: t("ha.confirm_release_title"),
      icon: <WarningOutlined />,
      content: <p>{t("ha.release_warn")}</p>,
      okText: t("ha.release"),
      okButtonProps: { danger: true },
      cancelText: t("utils.cancel"),
      onOk: () => takeOverMutation.mutate("BACKUP"),
    });
  };

  // 同步方向固定是「BACKUP 這台去跟 MASTER 要資料」，MASTER 那台不會有這個按鈕
  const confirmSync = () => {
    setOpen(false);
    Modal.confirm({
      title: t("ha.confirm_sync_title", { label: t("ha.sync_item_cargo") }),
      icon: <WarningOutlined />,
      content: (
        <>
          <p>{t("ha.sync_warn")}</p>
          <p>{t("ha.sync_scope")}</p>
          <p>{t("ha.sync_safety")}</p>
        </>
      ),
      okText: t("ha.confirm_sync_ok"),
      cancelText: t("utils.cancel"),
      onOk: () => syncMutation.mutate(),
    });
  };

  const panel = (
    <Panel $compact={compact} role="dialog" aria-label={t("ha.panel_title")}>
      <PanelHead>
        <Eyebrow>Redundancy</Eyebrow>
        <HeadRow>
          <HeadTitle>{t("ha.panel_title")}</HeadTitle>
          <RoleMark $tone={roleTone}>
            <Dot $tone={roleTone} />
            {tagLabel}
          </RoleMark>
        </HeadRow>
      </PanelHead>

      <Body>
        {issues.length > 0 && (
          <Issues>
            {issues.map((issue) => (
              <IssueRow key={issue.text} $tone={issue.level}>
                {issue.level === "error" ? (
                  <ExclamationCircleFilled />
                ) : (
                  <WarningFilled />
                )}
                <span>{issue.text}</span>
              </IssueRow>
            ))}
          </Issues>
        )}

        <Section>
          <SectionTitle>{t("ha.this_host")}</SectionTitle>
          <Label>{t("ha.row_role")}</Label>
          <Value>
            <RoleValue>{tagLabel}</RoleValue>
          </Value>
          <Label>{t("ha.row_arbiter")}</Label>
          {arb ? ok(t("ha.ok")) : bad(t("ha.unreachable"))}
          <Label>VIP</Label>
          {arb?.has_vip === undefined ? (
            unknown
          ) : (
            <Value>
              <Dot $tone={arb.has_vip ? "ok" : "idle"} />
              {arb.has_vip ? t("ha.vip_here") : t("ha.vip_not_here")}
              {arb.vip && <Mono>{arb.vip}</Mono>}
            </Value>
          )}
          {showEcs && (
            <>
              <Label>ECS</Label>
              {arb?.self.ecs ? ok(t("ha.connected")) : idle(t("ha.not_connected"))}
            </>
          )}
        </Section>

        <Section>
          <SectionTitle>{t("ha.peer_host")}</SectionTitle>
          <Label>{t("ha.row_link")}</Label>
          {!arb ? unknown : arb.other.ha ? ok(t("ha.ok")) : bad(t("ha.disconnected"))}
          <Label>{t("ha.row_peer_fleet")}</Label>
          {peerKnown ? (arb.other.fleet ? ok(t("ha.running")) : bad(t("ha.stopped"))) : unknown}
          <Label>{t("ha.row_role")}</Label>
          {peerKnown && arb.other.is_master !== undefined ? (
            <Value>
              <RoleValue>{roleName(arb.other.is_master)}</RoleValue>
            </Value>
          ) : (
            unknown
          )}
        </Section>

        {can("system.ha") && (
          <Actions>
            {isMaster ? (
              <ActionButton
                type="button"
                $variant="danger"
                disabled={!arb || takeOverMutation.isPending}
                onClick={confirmRelease}
              >
                {takeOverMutation.isPending && <SyncOutlined spin />}
                {t("ha.release")}
              </ActionButton>
            ) : (
              <>
                <ActionButton
                  type="button"
                  $variant="primary"
                  disabled={!arb || takeOverMutation.isPending}
                  onClick={confirmTakeOver}
                >
                  {takeOverMutation.isPending ? <SyncOutlined spin /> : <CrownOutlined />}
                  {t("ha.take_over")}
                </ActionButton>
                <ActionButton
                  type="button"
                  $variant="ghost"
                  disabled={syncMutation.isPending}
                  onClick={confirmSync}
                >
                  <SyncOutlined spin={syncMutation.isPending} />
                  {t("ha.sync_from_master")}
                </ActionButton>
              </>
            )}
          </Actions>
        )}
      </Body>
    </Panel>
  );

  return (
    <Wrap ref={wrapRef}>
      {contextHolder}
      <Trigger
        type="button"
        $tone={tagTone}
        $open={open}
        aria-label={tagLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t("ha.panel_title")}
        onClick={() => setOpen((v) => !v)}
      >
        {worst ? tagIcon : compact ? tagIcon : <Dot $tone={tagTone} />}
        {!compact && tagLabel}
        {issues.length > 0 && <CountChip $tone={tagTone}>{issues.length}</CountChip>}
      </Trigger>
      {open && panel}
    </Wrap>
  );
};

export default HaStatusWidget;

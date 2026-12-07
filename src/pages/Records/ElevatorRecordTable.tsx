import { FC, useState } from "react";
import {
  Alert,
  Button,
  DatePicker,
  Flex,
  Input,
  message,
  Modal,
  Select,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import useElevatorRecords, {
  ELEVATOR_DISPOSITIONS,
  ELEVATOR_STATUSES,
  ElevatorRecord,
  ElevatorRecordFilter,
  EXPORT_LIMIT,
  getElevatorRecords,
  PICKUP_SOURCES,
} from "@/api/useElevatorRecords";
import MissionDetailModal from "@/components/MissionDetail/MissionDetailModal";
import { errorHandler } from "@/utils/utils";
import { ErrorResponse } from "@/utils/globalType";

const { Text } = Typography;

const Wrap = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-md);
  background: var(--c-bg);
  border: 1px solid var(--c-header-border);
  border-radius: 4px;
`;

const LinkButton = styled(Button)`
  && {
    height: auto;
    padding: 0;
  }
`;

const PAGE_SIZE = 20;

const STATUS_COLOR = {
  RUNNING: "processing",
  COMPLETED: "success",
  FORCE_RESET: "warning",
  INTERRUPTED: "default",
} as const;

const fmt = (v?: string | null) =>
  v ? dayjs(v).format("YYYY-MM-DD HH:mm:ss") : "";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  // 條碼 / 讀碼器原始內容開頭是公式字元時, 試算表會當公式執行
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

const operatorOf = (r: ElevatorRecord) =>
  [r.trigger_source?.account, r.trigger_source?.clientName]
    .filter(Boolean)
    .join(" / ");

/** 電梯任務報表: 一次電梯流程一列 (條碼、叉車掃描、貨物被誰取走) */
const ElevatorRecordTable: FC = () => {
  const { t } = useTranslation();
  const [messageApi, contextHolder] = message.useMessage();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<ElevatorRecordFilter>({});
  const [missionId, setMissionId] = useState<string | null>(null);
  const [cargoOf, setCargoOf] = useState<ElevatorRecord | null>(null);
  const [exporting, setExporting] = useState(false);
  const { data, isPending: isLoading, isError } = useElevatorRecords(
    page,
    PAGE_SIZE,
    filter,
  );

  const updateFilter = (patch: Partial<ElevatorRecordFilter>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await getElevatorRecords(1, EXPORT_LIMIT, filter);
      const head = [
        t("elevator_records.started_at"),
        t("elevator_records.ended_at"),
        t("elevator_records.trigger"),
        t("elevator_records.operator"),
        t("elevator_records.status"),
        t("elevator_records.barcode_result"),
        t("elevator_records.barcode"),
        t("elevator_records.read_count"),
        t("elevator_records.invalid_reads"),
        t("elevator_records.fork_mission"),
        t("elevator_records.mission_issue"),
        t("elevator_records.fork_amr"),
        t("elevator_records.fork_result"),
        t("elevator_records.fork_type"),
        t("elevator_records.fork_gen"),
        t("elevator_records.final_type"),
        t("elevator_records.disposition_title"),
        t("elevator_records.pickup_mission"),
        t("elevator_records.pickup_source"),
        t("elevator_records.pickup_amr"),
        t("elevator_records.left_at"),
      ];
      const lines = all.data.map((r) =>
        [
          fmt(r.started_at),
          fmt(r.ended_at),
          t(`elevator_records.trigger_type.${r.trigger_type}`),
          operatorOf(r),
          t(`elevator_records.status_type.${r.status}`),
          r.barcode_result,
          r.barcode,
          r.barcode_read_count,
          r.barcode_invalid_reads?.map((v) => v.data).join(" | "),
          // 任務 ID 是純數字, 加 tab 讓試算表不要轉成科學記號
          r.fork_mission_id ? `\t${r.fork_mission_id}` : "",
          issuesOf(r).join(" | "),
          r.fork_amr_id,
          r.fork_success === null
            ? ""
            : r.fork_success
              ? t("elevator_records.success")
              : t("elevator_records.failed"),
          r.fork_type,
          r.fork_gen,
          r.final_type,
          t(`elevator_records.disposition.${r.disposition.type}`),
          r.disposition.missionId ? `\t${r.disposition.missionId}` : "",
          r.disposition.source
            ? t(`elevator_records.source.${r.disposition.source}`)
            : "",
          r.disposition.amrId,
          fmt(r.disposition.at),
        ]
          .map(csvCell)
          .join(","),
      );
      const blob = new Blob(
        ["﻿" + [head.map(csvCell).join(","), ...lines].join("\n")],
        { type: "text/csv;charset=utf-8" },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `elevator-records-${dayjs().format("YYYYMMDD-HHmmss")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      if (all.total > all.data.length) {
        void messageApi.warning(
          t("elevator_records.export_truncated", { count: all.data.length }),
        );
      }
    } catch (e) {
      errorHandler(e as ErrorResponse, messageApi);
    } finally {
      setExporting(false);
    }
  };

  function issuesOf(r: ElevatorRecord) {
    return [
      r.mission_create_failed_at
        ? t("elevator_records.mission_create_failed")
        : "",
      r.fork_mission_canceled ? t("elevator_records.mission_canceled") : "",
    ].filter(Boolean);
  }

  const missionLink = (id: string) => (
    <LinkButton type="link" size="small" onClick={() => setMissionId(id)}>
      {id}
    </LinkButton>
  );

  const columns: ColumnsType<ElevatorRecord> = [
    {
      title: t("elevator_records.started_at"),
      key: "started_at",
      width: 170,
      render: (_, r) => (
        <>
          <div>{fmt(r.started_at)}</div>
          <Text type="secondary">
            {t(`elevator_records.trigger_type.${r.trigger_type}`)}
            {operatorOf(r) ? ` · ${operatorOf(r)}` : ""}
          </Text>
        </>
      ),
    },
    {
      title: t("elevator_records.barcode"),
      key: "barcode",
      width: 190,
      render: (_, r) => (
        <>
          <div>
            {r.barcode ? (
              <Text code copyable>
                {r.barcode}
              </Text>
            ) : r.barcode_result === "FAILED" ? (
              <Tag color="error">{t("elevator_records.barcode_failed")}</Tag>
            ) : (
              "—"
            )}
          </div>
          <Text type="secondary">
            {t("elevator_records.read_times", { count: r.barcode_read_count })}
          </Text>
          {r.barcode_invalid_reads?.length ? (
            <Tooltip
              title={r.barcode_invalid_reads.map((v, i) => (
                <div key={i}>
                  {dayjs(v.at).format("HH:mm:ss")} {v.data || "—"}
                </div>
              ))}
            >
              <Tag color="warning" style={{ marginLeft: 8 }}>
                {t("elevator_records.invalid_reads")}{" "}
                {r.barcode_invalid_reads.length}
              </Tag>
            </Tooltip>
          ) : null}
        </>
      ),
    },
    {
      title: t("elevator_records.fork_scan"),
      key: "fork",
      width: 230,
      render: (_, r) => (
        <>
          {r.fork_at ? (
            <>
              <div>
                <Tag color={r.fork_success ? "success" : "error"}>
                  {r.fork_success
                    ? t("elevator_records.success")
                    : t("elevator_records.failed")}
                </Tag>
                {r.fork_amr_id}
              </div>
              <div>
                {t("elevator_records.fork_type")}: {r.fork_type || "—"} /{" "}
                {r.fork_gen || "—"}
              </div>
              <Text type="secondary">
                {t("elevator_records.final_type")}: {r.final_type || "—"}
              </Text>
            </>
          ) : (
            <Text type="secondary">{t("elevator_records.no_fork_result")}</Text>
          )}
          {r.fork_mission_id ? (
            <div>{missionLink(r.fork_mission_id)}</div>
          ) : null}
        </>
      ),
    },
    {
      title: t("elevator_records.status"),
      key: "status",
      width: 150,
      render: (_, r) => (
        <Flex vertical gap={4} align="flex-start">
          <Tag color={STATUS_COLOR[r.status]}>
            {t(`elevator_records.status_type.${r.status}`)}
          </Tag>
          {issuesOf(r).map((v) => (
            <Tag key={v} color="error">
              {v}
            </Tag>
          ))}
        </Flex>
      ),
    },
    {
      title: t("elevator_records.disposition_title"),
      key: "disposition",
      width: 230,
      render: (_, r) => {
        const d = r.disposition;
        return (
          <>
            <div>{t(`elevator_records.disposition.${d.type}`)}</div>
            {d.missionId ? <div>{missionLink(d.missionId)}</div> : null}
            {d.source ? (
              <Tag color={d.source === "PAC" ? "blue" : "default"}>
                {t(`elevator_records.source.${d.source}`)}
              </Tag>
            ) : null}
            {d.at ? (
              <div>
                <Text type="secondary">
                  {fmt(d.at)} {d.amrId}
                </Text>
              </div>
            ) : null}
          </>
        );
      },
    },
    {
      title: t("elevator_records.cargo"),
      key: "cargo",
      width: 100,
      render: (_, r) =>
        r.cargo_history.length ? (
          <Button size="small" onClick={() => setCargoOf(r)}>
            {t("elevator_records.cargo_history")}
          </Button>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <Wrap>
      {contextHolder}
      <Flex gap="small" wrap align="center">
        <DatePicker.RangePicker
          showTime
          onChange={(v) =>
            updateFilter({
              from: v?.[0]?.valueOf(),
              to: v?.[1]?.valueOf(),
            })
          }
        />
        <Input.Search
          allowClear
          style={{ width: 200 }}
          placeholder={t("elevator_records.search_barcode")}
          onSearch={(barcode) => updateFilter({ barcode: barcode.trim() })}
        />
        <Input.Search
          allowClear
          style={{ width: 220 }}
          placeholder={t("elevator_records.search_mission")}
          onSearch={(v) => updateFilter({ missionId: v.trim() })}
        />
        <Select
          allowClear
          style={{ width: 150 }}
          placeholder={t("elevator_records.status")}
          onChange={(status) => updateFilter({ status })}
          options={ELEVATOR_STATUSES.map((v) => ({
            value: v,
            label: t(`elevator_records.status_type.${v}`),
          }))}
        />
        <Select
          allowClear
          style={{ width: 180 }}
          placeholder={t("elevator_records.disposition_title")}
          onChange={(disposition) => updateFilter({ disposition })}
          options={ELEVATOR_DISPOSITIONS.map((v) => ({
            value: v,
            label: t(`elevator_records.disposition.${v}`),
          }))}
        />
        <Select
          allowClear
          style={{ width: 150 }}
          placeholder={t("elevator_records.pickup_source")}
          onChange={(source) => updateFilter({ source })}
          options={PICKUP_SOURCES.map((v) => ({
            value: v,
            label: t(`elevator_records.source.${v}`),
          }))}
        />
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          disabled={!data?.total}
          onClick={() => void exportCsv()}
        >
          {t("elevator_records.export_csv")}
        </Button>
      </Flex>

      {isError ? (
        <Alert type="error" showIcon message={t("elevator_records.load_failed")} />
      ) : null}
      {data?.truncated ? (
        <Alert type="info" showIcon message={t("elevator_records.truncated")} />
      ) : null}

      <Table<ElevatorRecord>
        size="small"
        rowKey="id"
        loading={isLoading}
        dataSource={data?.data ?? []}
        columns={columns}
        scroll={{ x: 1070 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          showSizeChanger: false,
          onChange: setPage,
        }}
      />

      <Modal
        open={!!cargoOf}
        onCancel={() => setCargoOf(null)}
        footer={null}
        title={`${t("elevator_records.cargo_history")} ${cargoOf?.barcode ?? ""}`}
        destroyOnHidden
      >
        <Text type="secondary" copyable={{ text: cargoOf?.cargo_info_id ?? "" }}>
          {cargoOf?.cargo_info_id}
        </Text>
        <Timeline
          style={{ marginTop: 16 }}
          items={cargoOf?.cargo_history.map((h, i) => ({
            key: i,
            children: (
              <>
                <div>
                  <Tag>{h.action}</Tag>
                  {fmt(h.timestamp)}
                </div>
                <div>{h.description}</div>
                {h.mission_id ? missionLink(h.mission_id) : null}
              </>
            ),
          }))}
        />
      </Modal>

      <MissionDetailModal
        missionId={missionId}
        onClose={() => setMissionId(null)}
      />
    </Wrap>
  );
};

export default ElevatorRecordTable;

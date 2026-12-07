import { FC, useEffect, useState } from "react";
import { Button, DatePicker, Input, Select } from "antd";
import { FilterOutlined, SearchOutlined } from "@ant-design/icons";
import { useAtom } from "jotai";
import { useQuery } from "@tanstack/react-query";
import dayjs, { Dayjs } from "dayjs";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import client from "@/api/axiosClient";
import { mq } from "@/styles/responsive";
import { EMPTY_RECORD_FILTER, isFilterActive, recordFilterAtom } from "./recordFilter";

const { RangePicker } = DatePicker;

// 外觀跟下面的紀錄面板同一套; 有條件時左邊色條變強調色, 一眼看得出「現在有篩選」
const Bar = styled.section<{ $active: boolean }>`
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  background: var(--c-bg);
  border: 1px solid var(--c-header-border);
  border-left: 4px solid
    ${({ $active }) => ($active ? "var(--c-header-accent)" : "var(--c-border-strong)")};
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  font-family: "Roboto Mono", monospace;

  .ant-picker {
    flex: 1 1 100%;
    min-width: 0;
  }
  .amr-select,
  .keyword {
    flex: 1 1 160px;
    min-width: 0;
  }

  ${mq.pad} {
    .ant-picker {
      flex: 0 1 380px;
    }
    .amr-select {
      flex: 1 1 220px;
    }
    .keyword {
      flex: 1 1 200px;
    }
  }
`;

const Label = styled.span<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--font-sm);
  font-weight: 600;
  letter-spacing: 1px;
  white-space: nowrap;
  color: ${({ $active }) => ($active ? "var(--c-header-accent)" : "var(--c-text-secondary)")};
`;

const Hint = styled.span`
  font-size: 11px;
  color: var(--c-text-muted);
  white-space: nowrap;
`;

const useAmrOptions = () =>
  useQuery({
    queryKey: ["records-filter-options"],
    queryFn: async () => {
      const { data } = await client.get<{ amrIds: string[] }>(
        "api/records/alarm-filter-options",
      );
      return data.amrIds;
    },
    staleTime: 60_000,
  });

const KEYWORD_DELAY_MS = 400;

/** 紀錄頁最上面的共用篩選列: 條件同時套到系統告警 / 警告 / 異常 / E-stop 四張表 */
const RecordFilterBar: FC = () => {
  const { t } = useTranslation();
  const [filter, setFilter] = useAtom(recordFilterAtom);
  const { data: amrIds = [], isPending: isLoading } = useAmrOptions();
  const active = isFilterActive(filter);

  // 關鍵字打完停一下才查, 不要每打一個字四張表都重查
  const [keyword, setKeyword] = useState(filter.q);
  useEffect(() => setKeyword(filter.q), [filter.q]);
  useEffect(() => {
    if (keyword === filter.q) return;
    const timer = setTimeout(
      () => setFilter((f) => ({ ...f, q: keyword })),
      KEYWORD_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [keyword, filter.q, setFilter]);

  // 相對時間在按下去的當下才算, 不然頁面開久了「最近 1 小時」會停在打開頁面那時
  const recent = (amount: number, unit: "minute" | "hour"): [Dayjs, Dayjs] => {
    const now = dayjs();
    return [now.subtract(amount, unit), now];
  };
  const presets = [
    { label: t("records.filter.last_15m"), value: () => recent(15, "minute") },
    { label: t("records.filter.last_1h"), value: () => recent(1, "hour") },
    { label: t("records.filter.last_6h"), value: () => recent(6, "hour") },
    { label: t("records.filter.last_24h"), value: () => recent(24, "hour") },
    {
      label: t("records.filter.today"),
      value: () => [dayjs().startOf("day"), dayjs().endOf("day")] as [Dayjs, Dayjs],
    },
    {
      label: t("records.filter.yesterday"),
      value: () => {
        const d = dayjs().subtract(1, "day");
        return [d.startOf("day"), d.endOf("day")] as [Dayjs, Dayjs];
      },
    },
  ];

  // 已選但清單裡沒有的車號 (例如從表格點進來的) 也要列出來, 不然標籤會顯示成空白
  const options = [...new Set([...amrIds, ...filter.amrIds])].map((id) => ({
    label: id,
    value: id,
  }));

  return (
    <Bar $active={active} data-testid="record-filter-bar">
      <Label $active={active}>
        <FilterOutlined />
        {t("records.filter.title")}
      </Label>
      <RangePicker
        value={filter.range}
        showTime={{ format: "HH:mm" }}
        format="YYYY-MM-DD HH:mm"
        presets={presets}
        onChange={(val) =>
          setFilter((f) => ({ ...f, range: (val as [Dayjs, Dayjs] | null) ?? null }))
        }
        allowClear
      />
      <Select
        className="amr-select"
        mode="multiple"
        allowClear
        showSearch
        maxTagCount="responsive"
        loading={isLoading}
        placeholder={t("records.filter.amr_placeholder")}
        value={filter.amrIds}
        options={options}
        onChange={(ids: string[]) => setFilter((f) => ({ ...f, amrIds: ids }))}
      />
      <Input
        className="keyword"
        allowClear
        prefix={<SearchOutlined />}
        placeholder={t("records.filter.keyword_placeholder")}
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        onPressEnter={() => setFilter((f) => ({ ...f, q: keyword }))}
      />
      <Button disabled={!active} onClick={() => setFilter(EMPTY_RECORD_FILTER)}>
        {t("records.filter.clear")}
      </Button>
      <Hint>{t("records.filter.hint")}</Hint>
    </Bar>
  );
};

export default RecordFilterBar;

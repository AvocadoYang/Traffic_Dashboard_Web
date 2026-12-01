import { FC, ReactNode, useState } from "react";
import { ConfigProvider, Splitter } from "antd";
import { useAtomValue } from "jotai";
import styled from "styled-components";
import { themeAtom } from "@/theme";

const STORAGE_KEY = "records-splitter-sizes";

// 拖到最小時表頭、時間篩選跟分頁還看得到,表格留得下幾列
const MIN_COLUMN = 300;
const MIN_ROW = 220;

type Sizes = { rows: number[]; cols: number[] };

/** 比例 (0~100); 存比例不存 px, 換螢幕大小才不會跑版 */
const DEFAULT_SIZES: Sizes = {
  rows: [50, 50],
  cols: [100 / 3, 100 / 3, 100 / 3],
};

const isRatios = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((v) => typeof v === "number" && v > 0 && v < 100);

const loadSizes = (): Sizes => {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<Sizes>;
    return {
      rows: isRatios(saved.rows, 2) ? saved.rows : DEFAULT_SIZES.rows,
      cols: isRatios(saved.cols, 3) ? saved.cols : DEFAULT_SIZES.cols,
    };
  } catch {
    return DEFAULT_SIZES;
  }
};

const toRatios = (pixels: number[]) => {
  const total = pixels.reduce((sum, v) => sum + v, 0);
  return pixels.map((v) => (v / total) * 100);
};

const Wrap = styled.div`
  flex: 1 1 auto;
  /* 上下兩排的最小高度加起來,視窗再矮就讓整頁捲動 */
  min-height: ${MIN_ROW * 2 + 20}px;
`;

// 面板元件本身是 flex column, 這層讓它填滿 Splitter 給的格子;
// padding 是面板跟拖曳線之間的空隙
const Cell = styled.div<{ $pad: string }>`
  height: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: ${({ $pad }) => $pad};

  > * {
    flex: 1 1 auto;
    min-height: 0;
  }
`;

const GAP = "var(--space-xs, 4px)";

/** 桌機版紀錄頁: 上排三個表格左右可拖, 跟下面那一列上下可拖 */
const RecordSplitter: FC<{
  columns: [ReactNode, ReactNode, ReactNode];
  bottom: ReactNode;
}> = ({ columns, bottom }) => {
  // 只在進頁面時讀一次, 之後的大小由 Splitter 自己管
  const [initial] = useState(loadSizes);
  const { colors } = useAtomValue(themeAtom);

  const save = (patch: Partial<Sizes>) => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...loadSizes(), ...patch }),
      );
    } catch {
      // 存不進去只是下次進來回到預設大小
    }
  };

  const columnPad = [
    `0 ${GAP} ${GAP} 0`,
    `0 ${GAP} ${GAP}`,
    `0 0 ${GAP} ${GAP}`,
  ];

  return (
    <Wrap>
      <ConfigProvider
        theme={{
          components: {
            Splitter: {
              colorFill: colors.borderStrong,
              controlItemBgActiveHover: colors.headerAccent,
              controlItemBgHover: colors.bgSubtle,
            },
          },
        }}
      >
        <Splitter
          orientation="vertical"
          onResizeEnd={(sizes) => save({ rows: toRatios(sizes) })}
        >
          <Splitter.Panel defaultSize={`${initial.rows[0]}%`} min={MIN_ROW}>
            <Splitter onResizeEnd={(sizes) => save({ cols: toRatios(sizes) })}>
              {columns.map((content, i) => (
                <Splitter.Panel
                  key={i}
                  defaultSize={`${initial.cols[i]}%`}
                  min={MIN_COLUMN}
                >
                  <Cell $pad={columnPad[i]}>{content}</Cell>
                </Splitter.Panel>
              ))}
            </Splitter>
          </Splitter.Panel>
          <Splitter.Panel defaultSize={`${initial.rows[1]}%`} min={MIN_ROW}>
            <Cell $pad={`${GAP} 0 0`}>{bottom}</Cell>
          </Splitter.Panel>
        </Splitter>
      </ConfigProvider>
    </Wrap>
  );
};

export default RecordSplitter;

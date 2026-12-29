import { FC, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import dayjs from "dayjs";
import type { TimelineEvent } from "@/api/useTrackArchive";
import { WAIT_COLOR, amrColor } from "@/components/CanvasMap/draw";
import { waitedText } from "../WaitArrows3D";
import type { WaitNow } from "./trafficAt";
import { EVENT_COLOR, MUTUAL_COLOR } from "./colors";

/**
 * 回放畫面左上角: 播到幾點、哪幾台車在等誰 (等多久、為什麼)、剛發生的事件。
 * 影片會照著畫 (paintDom), 所以只用底色和文字, 不用圖示; 影片沒辦法點, 要看的都直接寫出來。
 */

/** 最多列幾筆, 太多會蓋住車 */
const MAX_WAITS = 4;
const MAX_EVENTS = 2;

/** 畫面比這個窄: 讓開右上角的鏡頭列 */
const NARROW_W = 760;
/** 手機: 只寫誰等誰, 不寫原因, 免得整個畫面都是字 */
const PHONE_W = 480;

const Panel = styled.div<{ $width: number }>`
  position: absolute;
  left: 10px;
  top: ${({ $width }) => ($width < PHONE_W ? 84 : $width < NARROW_W ? 54 : 10)}px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  max-width: ${({ $width }) => ($width < PHONE_W ? "calc(100% - 20px)" : "min(440px, 46%)")};
  pointer-events: none;
  color: #ffffff;
  font-size: 12px;
  line-height: 17px;

  .clock {
    padding: 4px 10px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.72);
    font-size: 16px;
    line-height: 22px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .row {
    display: flex;
    gap: 7px;
    padding: 4px 9px 5px 0;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.72);
  }
  /* 左邊的色條: 橘 = 在等, 紅 = 互相等待, 其他照事件的顏色 */
  .edge {
    flex: 0 0 4px;
    margin: -4px 0 -5px;
    border-radius: 2px;
  }
  .who {
    font-weight: 600;
  }
  .tag {
    display: inline-block;
    white-space: nowrap;
    margin-left: 6px;
    padding: 0 6px;
    border-radius: 3px;
    background: ${MUTUAL_COLOR};
    font-weight: 600;
  }
  .why {
    color: #d9d9d9;
  }
  .more {
    padding: 1px 9px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.72);
  }
`;

const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 5px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
`;

/** 後端的原因開頭是「5305 申請失敗, 」, 前面已經寫了要去 5305 就不重複 */
const reasonOf = (w: WaitNow) => (w.reason.startsWith(`${w.locationId} 申請失敗`) ? w.reason.replace(/^.*?申請失敗[,，]?\s*/, "") : w.reason);

const Car: FC<{ id: string }> = ({ id }) => (
  <>
    <Dot $color={amrColor(id)} />
    {id}
  </>
);

const ReplayInfo: FC<{ at: number; speed: number; waits: readonly WaitNow[]; events: readonly TimelineEvent[] }> = ({ at, speed, waits, events }) => {
  const { t } = useTranslation();
  // 量畫面的寬度 (不是視窗的): 右邊有任務表, 錄影時大小又是固定的
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(NARROW_W);
  useLayoutEffect(() => {
    const stage = ref.current?.parentElement;
    if (!stage) return;
    const measure = () => setWidth(stage.offsetWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(stage);
    return () => watch.disconnect();
  }, []);
  return (
    <Panel ref={ref} $width={width} data-testid="replay-info">
      <div className="clock">
        {dayjs(at).format("YYYY/MM/DD HH:mm:ss")} {speed}×
      </div>
      {waits.slice(0, MAX_WAITS).map((w) => (
        <div key={w.amrId} className="row" data-testid="replay-wait">
          <div className="edge" style={{ background: w.mutual ? MUTUAL_COLOR : WAIT_COLOR }} />
          <div>
            <div className="who">
              <Car id={w.amrId} /> {w.blockers.length ? t("fleet_replay.waits_for", { ids: w.blockers.join("、") }) : t("fleet_replay.waits_road")}{" "}
              {waitedText(at - w.since)}
              {w.mutual && <span className="tag">{t("fleet_replay.mutual")}</span>}
            </div>
            {width >= PHONE_W && (
              <div className="why">
                {t("fleet_replay.wait_target", { id: w.locationId })}: {reasonOf(w)}
              </div>
            )}
          </div>
        </div>
      ))}
      {waits.length > MAX_WAITS && <div className="more">{t("fleet_replay.more_waits", { n: waits.length - MAX_WAITS })}</div>}
      {(width >= PHONE_W ? events.slice(-MAX_EVENTS) : []).map((e, i) => (
        <div key={`${e.at}-${i}`} className="row">
          <div className="edge" style={{ background: EVENT_COLOR[e.kind] }} />
          <div>
            {dayjs(e.at).format("HH:mm:ss")} {e.amrId} {e.text}
          </div>
        </div>
      ))}
    </Panel>
  );
};

export default ReplayInfo;

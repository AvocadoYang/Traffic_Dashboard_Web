import { FC, useMemo } from "react";
import { Html } from "@react-three/drei";
import { useTranslation } from "react-i18next";
import { WAIT_COLOR, amrColor } from "@/components/CanvasMap/draw";
import { Dot, Dots3D, Roads3D, Segment } from "../MapLayers3D";
import WaitArrows3D from "../WaitArrows3D";
import type { ClaimNow, WaitNow } from "./trafficAt";
import type { Point } from "./autoFrame";

/**
 * 回放時的交管狀態 (3D): 每台車佔著的路線、點位用車的顏色加粗, 在等的點位畫橘色圈, 誰在等誰拉箭頭。
 */

/** 佔用的路線疊在原本的路線上, 粗一點才看得出來 (車的顏色可能跟路線差不多) */
const CLAIM_WIDTH = 8;

const Chip: FC<{ x: number; y: number; text: string; color: string; strong?: boolean }> = ({ x, y, text, color, strong = false }) => (
  <Html position={[x, 0.05, -y]} center style={{ pointerEvents: "none" }} zIndexRange={[strong ? 18 : 10, 0]}>
    <div
      style={{
        // 放在點位下方, 不蓋住點
        marginTop: strong ? 46 : 30,
        padding: "0 5px",
        borderRadius: 3,
        background: strong ? color : "rgba(0, 0, 0, 0.6)",
        color: "#ffffff",
        fontSize: strong ? 12 : 10,
        fontWeight: strong ? 600 : 400,
        lineHeight: strong ? "17px" : "14px",
        whiteSpace: "nowrap",
        userSelect: "none",
      }}
    >
      {text}
    </div>
  </Html>
);

const ReplayTraffic3D: FC<{
  claims: readonly ClaimNow[];
  waits: readonly WaitNow[];
  /** 播到的時間 (ms) */
  now: number;
  locations: ReadonlyMap<string, Point>;
  roads: ReadonlyMap<string, Segment>;
  /** 這幾台車佔的點位要寫編號 (全部都寫會太擠) */
  named: ReadonlySet<string>;
  ids: ReadonlySet<string>;
  poseOf: (amrId: string) => { x: number; y: number; yaw: number } | null;
}> = ({ claims, waits, now, locations, roads, named, ids, poseOf }) => {
  const { t } = useTranslation();
  const dots = useMemo<(Dot & { point: string; amrId: string })[]>(
    () =>
      claims.flatMap(({ amrId, points }) =>
        points.flatMap((point) => {
          const at = locations.get(point);
          return at ? [{ id: `${amrId}:${point}`, point, amrId, x: at.x, y: at.y, color: amrColor(amrId) }] : [];
        }),
      ),
    [claims, locations],
  );
  const claimed = useMemo<Segment[]>(
    () =>
      claims.flatMap((c) =>
        c.roads.flatMap((id) => {
          const r = roads.get(id);
          return r ? [{ ...r, color: amrColor(c.amrId) }] : [];
        }),
      ),
    [claims, roads],
  );
  const targets = useMemo(() => {
    const byPoint = new Map<string, Point>();
    for (const w of waits) {
      const at = locations.get(w.locationId);
      if (at) byPoint.set(w.locationId, at);
    }
    return byPoint;
  }, [waits, locations]);
  const waiting = useMemo(() => new Map(waits.map((w) => [w.amrId, w])), [waits]);
  const tracks = useMemo(() => ({ isShown: (id: string) => !!poseOf(id), positionOf: poseOf }), [poseOf]);

  return (
    <>
      <Roads3D segments={claimed} color="#ffffff" width={CLAIM_WIDTH} opacity={0.75} />
      {dots.length > 0 && <Dots3D dots={dots} size={13} />}
      {dots.map((d) => named.has(d.amrId) && !targets.has(d.point) && <Chip key={d.id} x={d.x} y={d.y} text={d.point} color={d.color} />)}
      {[...targets].map(([id, p]) => (
        <group key={id}>
          <mesh position={[p.x, 0.04, -p.y]} rotation-x={-Math.PI / 2} renderOrder={4}>
            <ringGeometry args={[0.55, 0.8, 40]} />
            <meshBasicMaterial color={WAIT_COLOR} depthWrite={false} transparent opacity={0.95} />
          </mesh>
          <Chip x={p.x} y={p.y} text={t("fleet_replay.wait_target", { id })} color={WAIT_COLOR} strong />
        </group>
      ))}
      <WaitArrows3D waits={waiting} ids={ids} tracks={tracks} now={now} />
    </>
  );
};

export default ReplayTraffic3D;

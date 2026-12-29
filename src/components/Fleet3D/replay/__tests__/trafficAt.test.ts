import { describe, expect, it } from "vitest";
import type { TrackTrafficData, VehicleTraffic } from "@/api/useTrackArchive";
import { claimsAt, focusAt, sampleAt, statusAt, waitMarks, waitsAt } from "../trafficAt";

const wait = (by: string, loc: string, since: number) => ({ by: [by], loc, why: `${loc} 申請失敗`, since });
const vehicle = (v: Partial<VehicleTraffic>): VehicleTraffic => ({ waits: [], claims: [], status: [], ...v });
const data = (v: Partial<TrackTrafficData>): TrackTrafficData => ({
  from: 0,
  to: 100_000,
  ids: [],
  vehicles: {},
  spans: [],
  cycles: [],
  since: 0,
  waitsFromLogUntil: null,
  ...v,
});

describe("sampleAt", () => {
  const list: [number, string][] = [[10, "a"], [20, "b"], [30, "c"]];
  it("找那個時間以前的最後一筆", () => {
    expect(sampleAt(list, 9)).toBeNull();
    expect(sampleAt(list, 10)?.[1]).toBe("a");
    expect(sampleAt(list, 29)?.[1]).toBe("b");
    expect(sampleAt(list, 999)?.[1]).toBe("c");
    expect(sampleAt([], 5)).toBeNull();
  });
});

describe("waitsAt", () => {
  const traffic = data({
    vehicles: {
      A: vehicle({ waits: [[10_000, wait("B", "5305", 9_000)], [40_000, null]] }),
      B: vehicle({ waits: [[8_000, wait("A", "5303", 8_000)], [30_000, null]] }),
    },
    cycles: [{ amrIds: ["A", "B"], from: 10_000, to: 30_000 }],
  });
  it("等最久的在前面, 互相等待的標出來", () => {
    expect(waitsAt(traffic, 20_000).map((w) => [w.amrId, w.locationId, w.mutual])).toEqual([
      ["B", "5303", true],
      ["A", "5305", true],
    ]);
  });
  it("還沒卡成一圈、或已經解開就不是互相等待", () => {
    expect(waitsAt(traffic, 9_000)).toMatchObject([{ amrId: "B", mutual: false }]);
    expect(waitsAt(traffic, 30_000)).toMatchObject([{ amrId: "A", since: 9_000, mutual: false }]);
    expect(waitsAt(traffic, 40_000)).toEqual([]);
  });
});

describe("claimsAt / statusAt", () => {
  const traffic = data({
    ids: ["1", "2", "1 <-> 2"],
    vehicles: {
      A: vehicle({
        claims: [[0, [], [0]], [5_000, [2], [0, 1]], [9_000, [], []]],
        status: [[0, "Standby", 0], [5_000, "移動中", 1], [9_000, "移動中", 3]],
      }),
    },
  });
  it("編號換回路和點位", () => {
    expect(claimsAt(traffic, 1_000)).toEqual([{ amrId: "A", roads: [], points: ["1"] }]);
    expect(claimsAt(traffic, 5_000)).toEqual([{ amrId: "A", roads: ["1 <-> 2"], points: ["1", "2"] }]);
    expect(claimsAt(traffic, 9_000)).toEqual([]);
  });
  it("狀態旗標", () => {
    expect(statusAt(traffic, "A", 1_000)).toEqual({ text: "Standby", paused: false, offline: false });
    expect(statusAt(traffic, "A", 6_000)).toEqual({ text: "移動中", paused: true, offline: false });
    expect(statusAt(traffic, "A", 9_000)).toEqual({ text: "移動中", paused: true, offline: true });
    expect(statusAt(traffic, "沒有這台", 0)).toBeNull();
  });
});

describe("waitMarks / focusAt", () => {
  const span = (amrId: string, by: string, from: number, to: number | null) => ({ amrId, blockers: [by], locationId: "5305", reason: "", from, to });
  const traffic = data({
    spans: [span("A", "B", 10_000, 14_000), span("A", "B", 20_000, 60_000), span("C", "D", 25_000, null), span("X", "Y", 0, 90_000)],
    cycles: [
      { amrIds: ["A", "B"], from: 30_000, to: 50_000 },
      { amrIds: ["A", "B"], from: 70_000, to: 71_000 },
    ],
  });
  const marks = waitMarks(traffic, (id) => id !== "X" && id !== "Y");
  it("等幾秒的不標, 沒畫出來的車不標, 還在等的算到查詢結束", () => {
    expect(marks.map((m) => [m.from, m.to, m.mutual, m.open])).toEqual([
      [20_000, 60_000, false, false],
      [25_000, 100_000, false, true],
      [30_000, 50_000, true, false],
    ]);
  });
  it("自動鏡頭: 互相等待優先, 再來是等最久的, 太短的不理", () => {
    expect(focusAt(marks, 5_000, 0)).toBeNull();
    expect(focusAt(marks, 22_000, 0)).toEqual(["A", "B"]);
    expect(focusAt(marks, 27_000, 0)).toEqual(["C", "D"]);
    expect(focusAt(marks, 40_000, 0)).toEqual(["A", "B"]);
    expect(focusAt(marks, 40_000, 30_000)).toEqual(["C", "D"]);
    expect(focusAt(marks, 40_000, 80_000)).toBeNull();
  });
});

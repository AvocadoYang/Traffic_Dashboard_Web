import { describe, expect, it } from "vitest";
import { defaultPreset, defaultSpeed, presetRanges, waitNear } from "../exportJob";
import type { WaitMark } from "../trafficAt";

const MIN = 60_000;
const whole = { from: 0, to: 60 * MIN };
const mark = (from: number, to: number, mutual = false): WaitMark => ({ from, to, open: false, mutual, amrIds: ["A", "B"] });

describe("匯出的時間範圍", () => {
  const single = mark(20 * MIN, 25 * MIN);
  const mutual = mark(21 * MIN, 24 * MIN, true);
  it("正在看的等待: 互相等待優先, 開始前幾秒也算", () => {
    expect(waitNear([single, mutual], 22 * MIN)).toBe(mutual);
    expect(waitNear([single, mutual], 20 * MIN - 5_000)).toBe(single);
    expect(waitNear([single, mutual], 10 * MIN)).toBeNull();
    expect(waitNear([single, mutual], 25 * MIN)).toBeNull();
  });
  it("這次等待前後各留 1 分鐘, 不超出查詢範圍", () => {
    expect(presetRanges(whole, 22 * MIN, mutual).wait).toEqual({ from: 20 * MIN, to: 25 * MIN });
    expect(presetRanges(whole, 30 * MIN, mark(5 * MIN, 60 * MIN)).wait).toEqual({ from: 4 * MIN, to: 60 * MIN });
    expect(presetRanges(whole, 2 * MIN, null)).toEqual({ near: { from: 0, to: 7 * MIN }, all: whole });
  });
  it("跟整段一樣的不列", () => {
    expect(presetRanges(whole, 0, mark(10_000, 60 * MIN))).toEqual({ near: { from: 0, to: 5 * MIN }, all: whole });
    const short = { from: 0, to: 3 * MIN };
    expect(presetRanges(short, MIN, mark(MIN, 3 * MIN))).toEqual({ all: short });
  });
  it("預設: 有在看等待就匯出那次, 範圍短就整段", () => {
    const pick = (w: typeof whole, wait: WaitMark | null) => defaultPreset(w, presetRanges(w, 22 * MIN, wait));
    expect(pick(whole, mutual)).toBe("wait");
    expect(pick(whole, null)).toBe("near");
    expect(pick({ from: 15 * MIN, to: 29 * MIN }, null)).toBe("all");
  });
});

describe("defaultSpeed", () => {
  it("影片不超過一分半的最慢速度", () => {
    expect(defaultSpeed({ from: 0, to: MIN })).toBe(1);
    expect(defaultSpeed({ from: 0, to: 5 * MIN })).toBe(5);
    expect(defaultSpeed({ from: 0, to: 10 * MIN })).toBe(15);
    expect(defaultSpeed(whole)).toBe(60);
    expect(defaultSpeed({ from: 0, to: 6 * 60 * MIN })).toBe(300);
  });
});

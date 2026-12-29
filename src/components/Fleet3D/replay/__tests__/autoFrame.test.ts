import { describe, expect, it } from "vitest";
import { AutoFrame, pointsBounds } from "../autoFrame";

const ASPECT = 16 / 9;

describe("AutoFrame", () => {
  it("框住所有的點, 越散離越遠, 再近也有下限", () => {
    const near = new AutoFrame().next([{ x: 0, y: 0 }, { x: 2, y: 0 }], "a", ASPECT)!;
    const far = new AutoFrame().next([{ x: 0, y: 0 }, { x: 80, y: 20 }], "a", ASPECT)!;
    expect(near).toMatchObject({ x: 1, y: 0 });
    expect(near.distance).toBeGreaterThanOrEqual(15);
    expect(far).toMatchObject({ x: 40, y: 10 });
    expect(far.distance).toBeGreaterThan(near.distance * 2);
  });

  it("車在框裡走動時鏡頭不動, 快跑出去才重新框", () => {
    const f = new AutoFrame();
    const a = f.next([{ x: 0, y: 0 }, { x: 20, y: 0 }], "a", ASPECT);
    expect(f.next([{ x: 1, y: 1 }, { x: 19, y: -1 }], "a", ASPECT)).toBe(a);
    const b = f.next([{ x: 0, y: 0 }, { x: 45, y: 0 }], "a", ASPECT);
    expect(b).not.toBe(a);
    expect(b!.x).toBe(22.5);
  });

  it("車聚得很近才拉近", () => {
    const f = new AutoFrame();
    const wide = f.next([{ x: 0, y: 0 }, { x: 100, y: 0 }], "a", ASPECT);
    expect(f.next([{ x: 20, y: 0 }, { x: 90, y: 0 }], "a", ASPECT)).toBe(wide);
    const close = f.next([{ x: 48, y: 0 }, { x: 52, y: 0 }], "a", ASPECT)!;
    expect(close.distance).toBeLessThan(wide!.distance * 0.55);
  });

  it("換了要看的車、或 reset 之後就重新框; 沒有車時停在原來的地方", () => {
    const f = new AutoFrame();
    const a = f.next([{ x: 0, y: 0 }, { x: 20, y: 0 }], "a", ASPECT);
    expect(f.next([], "a", ASPECT)).toBe(a);
    expect(f.next([{ x: 10, y: 0 }], "b", ASPECT)).toMatchObject({ x: 10, y: 0 });
    f.reset();
    expect(f.next([{ x: 11, y: 0 }], "b", ASPECT)).toMatchObject({ x: 11, y: 0 });
  });
});

describe("pointsBounds", () => {
  const image = { minX: -36, minY: -61, maxX: 70, maxY: 53 };

  it("只看點位佔的地方, 不是整張底圖; 底圖外面的點位不算", () => {
    expect(pointsBounds([{ x: -30, y: -4 }, { x: 38, y: 33 }, { x: 5000, y: 0 }], image)).toEqual({ minX: -30, minY: -4, maxX: 38, maxY: 33 });
  });

  it("沒有點位就是整張底圖, 地圖還沒讀到就沒有", () => {
    expect(pointsBounds([], image)).toBe(image);
    expect(pointsBounds([{ x: 0, y: 0 }], null)).toBeNull();
  });
});

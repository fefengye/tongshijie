import { describe, expect, it } from "vitest";
import { toPoints, ticks, valueRange } from "./trend";

describe("走势图的纵轴范围", () => {
  it("上下各留 12%", () => {
    const [lo, hi] = valueRange([10, 20], false);
    expect(lo).toBeCloseTo(8.8);
    expect(hi).toBeCloseTo(21.2);
  });

  it("下面留出的那一段不到 0 就截在 0", () => {
    const [lo, hi] = valueRange([0.5, 10], false);
    expect(lo).toBe(0);
    expect(hi).toBeCloseTo(11.14);
  });

  it("越大越好的指标都一样时，下面留一段", () => {
    const [lo, hi] = valueRange([5, 5], false);
    expect(lo).toBeCloseTo(4.88);
    expect(hi).toBeCloseTo(6.12);
  });

  it("越小越好的指标都一样时，上面留一段", () => {
    const [lo, hi] = valueRange([5, 5], true);
    expect(lo).toBeCloseTo(3.88);
    expect(hi).toBeCloseTo(5.12);
  });

  it("都是 0 时也有高度（原来会算出 0 除以 0，什么都画不出来）", () => {
    const [lo, hi] = valueRange([0, 0], false);
    expect(lo).toBe(0);
    expect(hi).toBeCloseTo(1.12);
  });
});

describe("走势图的纵轴刻度", () => {
  it("只取好读的数：10 到 30 之间取 15、20、25", () => {
    expect(ticks(11.3, 28.1)).toEqual([15, 20, 25]);
  });

  it("范围大时取整十、整百", () => {
    expect(ticks(2.4, 33)).toEqual([10, 20, 30]);
    expect(ticks(28, 252)).toEqual([50, 100, 150, 200, 250]);
  });

  it("不到 1 的间距带一位小数", () => {
    expect(ticks(0, 1.12)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  });

  it("上下一样时只有一个刻度，不会算不完", () => {
    expect(ticks(3, 3)).toEqual([3]);
  });
});

describe("toPoints", () => {
  const points = [
    { at: 3, value: 0 },
    { at: 1, value: 4 },
    { at: 2, value: -1 },
  ];

  it("按服务器给的顺序转成 [时间, 数值]", () => {
    expect(toPoints(points)).toEqual([
      [3, 0],
      [1, 4],
      [2, -1],
    ]);
  });

  it("positive 时去掉 0 和负数（没测出来的）", () => {
    expect(toPoints(points, true)).toEqual([[1, 4]]);
  });
});

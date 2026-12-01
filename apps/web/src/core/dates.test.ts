import { describe, expect, it } from "vitest";
import { daysInMonth, leadingBlanks, mondayIndex, monthOf, shiftMonth } from "./dates";

describe("年月的计算", () => {
  it("取日期所在的月份", () => {
    expect(monthOf("2026-11-30")).toBe("2026-11");
  });

  it("月份可以跨年往前或往后挪", () => {
    expect(shiftMonth("2026-11", 1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-03", -14)).toBe("2025-01");
  });

  it("每个月有多少天，闰年二月算 29 天", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-04")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
  });

  it("周一起始的日历，月初前面要空几格", () => {
    // 2026-12-01 是星期二
    expect(leadingBlanks("2026-12")).toBe(1);
    // 2026-11-01 是星期日，所以前面空 6 格
    expect(leadingBlanks("2026-11")).toBe(6);
    // 2026-06-01 是星期一，不用空
    expect(leadingBlanks("2026-06")).toBe(0);
  });

  it("星期的编号：周日是 0，周一是 0 以外的新下标", () => {
    expect(mondayIndex(1)).toBe(0);
    expect(mondayIndex(0)).toBe(6);
  });
});

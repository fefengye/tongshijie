import { describe, expect, it } from "vitest";
import type { PlanView } from "@eye/shared";
import { dateText, endText, monthText, rangeText, statusText, stepsText, toInput, weekdayText } from "./format";

const plan = (over: Partial<PlanView> = {}): PlanView => ({
  id: "plan-1",
  seq: 1,
  name: "外隐斜日常流程",
  steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge", load: 4 }],
  perDay: 2,
  weekdays: [3, 0],
  totalTarget: 60,
  status: "ended",
  startsOn: "2026-11-01",
  endsOn: "2026-11-30",
  endReason: "target",
  roundsDone: 60,
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("计划页的文字", () => {
  it("状态和结束的原因", () => {
    expect(statusText("active")).toBe("进行中");
    expect(statusText("paused")).toBe("已暂停");
    expect(endText(plan())).toBe("达成总目标");
    expect(endText(plan({ endReason: "manual" }))).toBe("手动结束");
    expect(endText(plan({ endReason: null }))).toBe("手动结束");
  });

  it("日期不带前导的零，月份带年份", () => {
    expect(dateText("2026-12-09")).toBe("12 月 9 日");
    expect(monthText("2026-12")).toBe("2026 年 12 月");
    expect(rangeText("2026-11-01", "2026-11-30")).toBe("11 月 1 日 至 11 月 30 日");
    expect(rangeText("2026-11-01", null)).toBe("11 月 1 日 至 —");
  });

  it("练习日按星期排，从周日开始", () => {
    expect(weekdayText([3, 0, 5])).toBe("周日、周三、周五");
    expect(weekdayText([])).toBe("");
    // 不改传进来的数组
    const days = [3, 0];
    weekdayText(days);
    expect(days).toEqual([3, 0]);
  });

  it("各步用游戏的名字，一行排开", () => {
    expect(stepsText(plan().steps)).toBe("轨迹追踪 → 集合保持");
    expect(stepsText([{ gameId: "no-such-game" }])).toBe("no-such-game");
  });

  it("变成表单的初始值时只留表单里的几项，数组另复制一份", () => {
    const input = toInput(plan());
    expect(input).toEqual({ name: "外隐斜日常流程", steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge", load: 4 }], perDay: 2, weekdays: [3, 0], totalTarget: 60 });
    const source = plan();
    const copy = toInput(source);
    copy.steps.push({ gameId: "trace-lines" });
    copy.weekdays.push(1);
    expect(source.steps).toHaveLength(2);
    expect(source.weekdays).toEqual([3, 0]);
  });
});

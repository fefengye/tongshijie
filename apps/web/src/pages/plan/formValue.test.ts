import { describe, expect, it } from "vitest";
import { parseTotalTarget, readPlanForm } from "./formValue";

const TOTAL_HINT = "填 1 到 1000 之间的整数，不填表示没有期限";
const ok = { name: " 外隐斜日常流程 ", steps: [{ gameId: "trace-lines" }], perDay: 1, weekdays: [3, 0], totalTarget: "60" };

describe("读计划表单", () => {
  it("没问题：名字去掉首尾空白，练习日排好，总目标变成数", () => {
    const read = readPlanForm(ok);
    expect(read.errors).toEqual({});
    expect(read.input).toEqual({ name: "外隐斜日常流程", steps: [{ gameId: "trace-lines" }], perDay: 1, weekdays: [0, 3], totalTarget: 60 });
  });

  it("总目标空着就是没有期限", () => {
    expect(parseTotalTarget("")).toEqual({ value: null, error: null });
    expect(parseTotalTarget("  ")).toEqual({ value: null, error: null });
    expect(parseTotalTarget(" 30 ")).toEqual({ value: 30, error: null });
    expect(readPlanForm({ ...ok, totalTarget: "" }).input?.totalTarget).toBeNull();
  });

  it("总目标不是 1 到 1000 的整数时报在它下面，别的地方不受影响", () => {
    for (const bad of ["0", "1.5", "1001", "-5"]) {
      expect(parseTotalTarget(bad)).toEqual({ value: null, error: TOTAL_HINT });
      const read = readPlanForm({ ...ok, totalTarget: bad });
      expect(read.input).toBeNull();
      expect(read.errors).toEqual({ totalTarget: TOTAL_HINT });
    }
  });

  it("名字空着、没选练习日时报在各自的输入框下面", () => {
    const read = readPlanForm({ ...ok, name: "  ", weekdays: [] });
    expect(read.input).toBeNull();
    expect(read.errors).toEqual({ name: "请给计划起个名字", weekdays: "至少选一个练习日" });
  });

  it("某一步有问题时报在「每天练什么」下面", () => {
    const read = readPlanForm({ ...ok, steps: [{ gameId: "Bad Id" }, { gameId: "trace-lines" }] });
    expect(read.input).toBeNull();
    expect(read.errors).toEqual({ steps: "游戏 ID 格式不对" });
    expect(readPlanForm({ ...ok, steps: [] }).errors).toEqual({ steps: "至少要有一个步骤" });
  });

  it("不改表单里传进来的数组和步骤", () => {
    const steps = [{ gameId: "trace-lines" }];
    const weekdays = [3, 0];
    readPlanForm({ ...ok, steps, weekdays });
    expect(steps).toEqual([{ gameId: "trace-lines" }]);
    expect(weekdays).toEqual([3, 0]);
  });
});

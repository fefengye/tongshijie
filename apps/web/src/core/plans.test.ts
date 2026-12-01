import { beforeEach, describe, expect, it } from "vitest";
import type { PlanView, TodayProgress } from "@eye/shared";
import { currentPlan, nextStepOf, noteStep, setCurrentPlan } from "./plans";
import { localDateOf } from "./storage";

const planView = (over: Partial<PlanView> = {}): PlanView => ({
  id: "plan-1",
  seq: 1,
  name: "外隐斜日常流程",
  steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge" }, { gameId: "near-balls" }],
  perDay: 1,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  totalTarget: null,
  status: "active",
  startsOn: localDateOf(),
  endsOn: null,
  endReason: null,
  roundsDone: 0,
  createdAt: "",
  updatedAt: "",
  ...over,
});

const progress = (over: Partial<TodayProgress> = {}): TodayProgress => ({
  date: localDateOf(),
  roundsDone: 0,
  perDay: 1,
  scheduled: true,
  stepCounts: [0, 0, 0],
  resumeStep: 0,
  ...over,
});

/** 设一份"当前计划"：今天的进度和计划本身 */
function given(today: Partial<TodayProgress> = {}, plan: Partial<PlanView> = {}): void {
  setCurrentPlan({ plan: planView(plan), today: progress(today) });
}

const today = () => currentPlan()!.today;

beforeEach(() => setCurrentPlan(null));

describe("结算后的下一项", () => {
  it("这一遍没走完就去下一步", () => {
    expect(nextStepOf(null, 0, 3)).toBe(1);
    expect(nextStepOf(null, 1, 3)).toBe(2);
  });

  it("没有进行中的计划时，走完一遍就不再建议", () => {
    expect(nextStepOf(null, 2, 3)).toBeNull();
  });

  it("走完一遍、今天还没练够遍数时，回到第一项", () => {
    given({ roundsDone: 1, perDay: 2, stepCounts: [2, 1, 2] });
    expect(nextStepOf(currentPlan(), 2, 3)).toBe(0);
  });

  it("今天的遍数够了、是休息日或计划暂停时，不再建议", () => {
    given({ roundsDone: 1 });
    expect(nextStepOf(currentPlan(), 2, 3)).toBeNull();
    given({ scheduled: false });
    expect(nextStepOf(currentPlan(), 2, 3)).toBeNull();
    given({}, { status: "paused" });
    expect(nextStepOf(currentPlan(), 2, 3)).toBeNull();
  });

  it("缓存里的进度不是今天的，不按它建议", () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    given({ date: localDateOf(yesterday.getTime()), roundsDone: 0 });
    expect(nextStepOf(currentPlan(), 2, 3)).toBeNull();
  });
});

describe("练完一步后先把今天的进度补上", () => {
  it("对应的步骤加一，遍数取各步的最小值，接着该练下一步", () => {
    given();
    noteStep("plan-1", 0, false);
    expect(today()).toMatchObject({ stepCounts: [1, 0, 0], roundsDone: 0, resumeStep: 1 });
    noteStep("plan-1", 1, false);
    expect(today()).toMatchObject({ stepCounts: [1, 1, 0], roundsDone: 0, resumeStep: 2 });
    noteStep("plan-1", 2, false);
    expect(today()).toMatchObject({ stepCounts: [1, 1, 1], roundsDone: 1, resumeStep: null });
    // 计划的累计遍数跟着加一
    expect(currentPlan()!.plan.roundsDone).toBe(1);
  });

  it("提前结束的那场不算", () => {
    given();
    noteStep("plan-1", 0, true);
    expect(today().stepCounts).toEqual([0, 0, 0]);
  });

  it("不是当前计划的，或者没有进行中的计划时，什么都不做", () => {
    given();
    noteStep("other", 0, false);
    expect(today().stepCounts).toEqual([0, 0, 0]);
    setCurrentPlan(null);
    noteStep("plan-1", 0, false);
    expect(currentPlan()).toBeNull();
  });

  it("遍数够了以后，接着该练的步骤清空；下一项也不再建议", () => {
    given({ stepCounts: [1, 1, 0] });
    noteStep("plan-1", 2, false);
    expect(today()).toMatchObject({ roundsDone: 1, resumeStep: null });
    expect(nextStepOf(currentPlan(), 2, 3)).toBeNull();
  });

  it("每日目标 2 遍时，第一遍做完接着从第一项再来", () => {
    given({ stepCounts: [1, 1, 0], perDay: 2 });
    noteStep("plan-1", 2, false);
    expect(today()).toMatchObject({ roundsDone: 1, perDay: 2, resumeStep: 0 });
    expect(currentPlan()!.plan.roundsDone).toBe(1);
    expect(nextStepOf(currentPlan(), 2, 3)).toBe(0);
  });
});

import type { PlanView, TodayProgress } from "@eye/shared";
import { describe, expect, it } from "vitest";
import { todayCall } from "./todayCall";

const planView = (over: Partial<PlanView> = {}): PlanView => ({
  id: "plan-1",
  seq: 1,
  name: "外隐斜日常流程",
  steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge" }],
  perDay: 1,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  totalTarget: null,
  status: "active",
  startsOn: "2026-11-01",
  endsOn: null,
  endReason: null,
  roundsDone: 0,
  createdAt: "",
  updatedAt: "",
  ...over,
});

const progress = (over: Partial<TodayProgress> = {}): TodayProgress => ({
  date: "2026-12-09",
  roundsDone: 0,
  perDay: 1,
  scheduled: true,
  stepCounts: [0, 0],
  resumeStep: 0,
  ...over,
});

type Call = ReturnType<typeof todayCall>;
const call = (today: Partial<TodayProgress> = {}, plan: Partial<PlanView> = {}): Call => todayCall({ plan: planView(plan), today: progress(today) });

describe("今天在计划上该做什么", () => {
  it("计划暂停时只是查看计划", () => {
    const c = call({}, { status: "paused" });
    expect(c).toMatchObject({ label: "查看计划", href: "#/plan", step: null, note: "计划已暂停", startHref: "#/plan" });
  });

  it("休息日可以从第一步练一轮，大按钮不去练", () => {
    const c = call({ scheduled: false });
    expect(c).toMatchObject({ label: "练一轮", href: "#/play/trace-lines?plan=plan-1&step=0", step: 0, note: "今天是休息日", startHref: "#/plan", startLabel: "查看计划" });
  });

  it("今天的遍数练够了，可以再练一轮", () => {
    const c = call({ roundsDone: 1, resumeStep: null });
    expect(c).toMatchObject({ label: "再练一轮", step: 0, note: "今天 1 / 1 遍，今天的目标已完成", startLabel: "再练一轮" });
  });

  it("还没练完：从没做完的那一步接着练", () => {
    const c = call({ stepCounts: [1, 0], resumeStep: 1 });
    expect(c).toMatchObject({ label: "接着练：集合保持", href: "#/play/hold-converge?plan=plan-1&step=1", step: 1, note: "今天 0 / 1 遍", startLabel: "开始今日训练" });
  });

  it("今天刚开始：从第一步开始今日训练", () => {
    const c = call();
    expect(c).toMatchObject({ label: "开始今日训练", step: 0, startHref: "#/play/trace-lines?plan=plan-1&step=0" });
  });

  it("计划里一步都没有：只给提示，不给去练的入口", () => {
    const c = call({}, { steps: [] });
    expect(c).toMatchObject({ label: "再练一轮", href: null, step: null, startHref: "#/plan" });
  });
});

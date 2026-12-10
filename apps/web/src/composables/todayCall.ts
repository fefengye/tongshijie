import type { PlanView } from "@eye/shared";
import type { RouteLocationRaw } from "vue-router";
import { GAME_NAMES } from "@/games/registry";

/** 今天在计划上该做什么。大厅首屏的「今天」卡片和计划页共用 */
export interface TodayCall {
  /** 按钮上的字 */
  label: string;
  /** 按钮去哪。null 表示今天没有可练的，只给提示 */
  to: RouteLocationRaw | null;
  /** 一句话说明今天的状态 */
  note: string;
  /** 大厅首屏大按钮该去哪：今天不用练（暂停、休息日）时去看计划 */
  startTo: RouteLocationRaw;
  startLabel: string;
}

/** 去练计划的某一步。地址的样子和游戏页认的一致：#/play/<游戏>?plan=<计划>&step=<第几步> */
export function playRoute(plan: PlanView, step: number): RouteLocationRaw {
  return { path: `/play/${plan.steps[step]?.gameId}`, query: { plan: plan.id, step: String(step) } };
}

export function todayCall(cur: { plan: PlanView; today: { roundsDone: number; perDay: number; scheduled: boolean; resumeStep: number | null } }): TodayCall {
  const { plan, today } = cur;
  const play = (step: number) => playRoute(plan, step);
  const progress = `今天 ${today.roundsDone} / ${today.perDay} 遍`;
  if (plan.status === "paused") {
    return { label: "查看计划", to: null, note: "计划已暂停", startTo: "/plan", startLabel: "查看计划" };
  }
  if (!today.scheduled) {
    return { label: "练一轮", to: plan.steps.length ? play(0) : null, note: "今天是休息日", startTo: "/plan", startLabel: "查看计划" };
  }
  if (today.roundsDone >= today.perDay || today.resumeStep === null || !plan.steps[today.resumeStep]) {
    const to = plan.steps.length ? play(0) : null;
    return { label: "再练一轮", to, note: `${progress}，今天的目标已完成`, startTo: to ?? "/plan", startLabel: "再练一轮" };
  }
  return {
    label: today.resumeStep === 0 ? "开始今日训练" : `接着练：${GAME_NAMES[plan.steps[today.resumeStep].gameId] ?? plan.steps[today.resumeStep].gameId}`,
    to: play(today.resumeStep),
    note: progress,
    startTo: play(today.resumeStep),
    startLabel: "开始今日训练",
  };
}

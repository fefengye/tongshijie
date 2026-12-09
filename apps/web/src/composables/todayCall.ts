import type { CurrentPlan } from "@eye/shared";
import { GAME_NAMES } from "@/games/registry";

/** 今天在计划上该做什么。大厅的今日卡片和计划页共用 */
export interface TodayCall {
  /** 按钮上的字 */
  label: string;
  /** 按钮去哪。null 表示今天没有可练的，只给提示 */
  href: string | null;
  /** 接着该练第几步（href 去练的时候）。页面用 vue-router 跳转时从这里拼地址 */
  step: number | null;
  /** 一句话说明今天的状态 */
  note: string;
  /** 大厅顶部大按钮该去哪 */
  startHref: string;
  startLabel: string;
}

export function todayCall(cur: CurrentPlan): TodayCall {
  const { plan, today } = cur;
  const play = (step: number) => `#/play/${plan.steps[step]?.gameId}?plan=${plan.id}&step=${step}`;
  const progress = `今天 ${today.roundsDone} / ${today.perDay} 遍`;
  if (plan.status === "paused") {
    return { label: "查看计划", href: "#/plan", step: null, note: "计划已暂停", startHref: "#/plan", startLabel: "查看计划" };
  }
  if (!today.scheduled) {
    return { label: "练一轮", href: plan.steps.length ? play(0) : null, step: plan.steps.length ? 0 : null, note: "今天是休息日", startHref: "#/plan", startLabel: "查看计划" };
  }
  if (today.roundsDone >= today.perDay || today.resumeStep === null || !plan.steps[today.resumeStep]) {
    const step = plan.steps.length ? 0 : null;
    return { label: "再练一轮", href: step === null ? null : play(step), step, note: `${progress}，今天的目标已完成`, startHref: step === null ? "#/plan" : play(step), startLabel: "再练一轮" };
  }
  const step = today.resumeStep;
  return {
    label: step === 0 ? "开始今日训练" : `接着练：${GAME_NAMES[plan.steps[step].gameId] ?? plan.steps[step].gameId}`,
    href: play(step),
    step,
    note: progress,
    startHref: play(step),
    startLabel: "开始今日训练",
  };
}

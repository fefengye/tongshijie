import type { DayState, PlanInput, PlanStatus, PlanStep, PlanView } from "@eye/shared";
import { GAME_NAMES } from "@/games/registry";

const STATUS_TEXT: Record<PlanStatus, string> = { active: "进行中", paused: "已暂停", ended: "已结束" };
const END_TEXT: Record<NonNullable<PlanView["endReason"]>, string> = { manual: "手动结束", target: "达成总目标" };
// 下标是星期几，0 表示周日
const WEEKDAY_NAMES = ["日", "一", "二", "三", "四", "五", "六"];

export const statusText = (status: PlanStatus): string => STATUS_TEXT[status];

/** 一个计划是怎么结束的 */
export const endText = (plan: PlanView): string => (plan.endReason === "target" ? END_TEXT.target : END_TEXT.manual);

/** 12 月 9 日 */
export const dateText = (date: string): string => `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8, 10))} 日`;

/** 2026 年 12 月 */
export const monthText = (month: string): string => `${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月`;

/** 周日、周三……按星期排（0 是周日） */
export function weekdayText(days: number[]): string {
  return [...days].sort((a, b) => a - b).map((w) => `周${WEEKDAY_NAMES[w] ?? "?"}`).join("、");
}

/** 从哪天到哪天。还没有结束日时写「—」 */
export const rangeText = (startsOn: string, endsOn: string | null): string => `${dateText(startsOn)} 至 ${endsOn ? dateText(endsOn) : "—"}`;

/** 计划里的各步排成一行：轨迹追踪 → 集合保持 */
export function stepsText(steps: ReadonlyArray<PlanStep>): string {
  return steps.map((s) => GAME_NAMES[s.gameId] ?? s.gameId).join(" → ");
}

/** 把服务器给的计划变成表单的初始值。数组都复制一份，表单里怎么改都动不到原对象 */
export function toInput(plan: PlanView): PlanInput {
  return { name: plan.name, steps: plan.steps.map((s) => ({ ...s })), perDay: plan.perDay, weekdays: [...plan.weekdays], totalTarget: plan.totalTarget };
}

/** 日历里一圈一天，每种状态的叫法。悬停提示和读屏用，图例里没有「不在计划里」 */
export const STATE_LABEL: Record<DayState, string> = { full: "完成", partial: "部分完成", missed: "没练", rest: "休息日", upcoming: "还没到", out: "不在计划里" };
export const LEGEND: DayState[] = ["full", "partial", "missed", "rest", "upcoming"];

// 下拉框的值只能是字符串：不加负荷用 none 表示
export const NO_LOAD = "none";
export const LOAD_OPTIONS = [{ value: NO_LOAD, label: "不加负荷" }, ...Array.from({ length: 16 }, (_, n) => ({ value: String(n + 1), label: `+${n + 1}Δ` }))];
export const PER_DAY_OPTIONS = [1, 2, 3, 4].map((n) => ({ value: String(n), label: `每天 ${n} 遍` }));

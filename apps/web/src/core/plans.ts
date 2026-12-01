import type { CurrentPlan, PlanCalendar, PlanInput, PlanPatch, PlanView, TodayProgress } from "@eye/shared";
import { client, request } from "./api";
import { localDateOf } from "./storage";

let cache: CurrentPlan | null = null;
const listeners = new Set<() => void>();

function set(next: CurrentPlan | null): void {
  cache = next;
  for (const fn of listeners) fn();
}

/** 进行中的计划和今天在它上面的进度。没有进行中的计划、或者还没取过时是 null */
export function currentPlan(): CurrentPlan | null {
  return cache;
}

export function todayProgress(): TodayProgress | null {
  return cache?.today ?? null;
}

/** 计划变化时调用。返回取消订阅的函数 */
export function onPlans(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 从服务器取进行中的计划和今天的进度 */
export async function loadPlans(): Promise<CurrentPlan | null> {
  const next = await request(() => client.api.plans.current.$get({ query: { today: localDateOf() } }));
  set(next);
  return next;
}

export function clearPlans(): void {
  set(null);
}

/** 直接设置当前的计划。页面代码用 loadPlans，这里主要给测试用 */
export function setCurrentPlan(next: CurrentPlan | null): void {
  set(next);
}

/** 新开一个计划。开了之后它就是进行中的计划 */
export async function createPlan(input: PlanInput): Promise<void> {
  await request(() => client.api.plans.$post({ query: { today: localDateOf() }, json: input }));
  await loadPlans();
}

/** 改计划。改了只影响之后 */
export async function updatePlan(id: string, patch: PlanPatch): Promise<void> {
  await request(() => client.api.plans[":id"].$patch({ param: { id }, json: { ...patch, today: localDateOf() } }));
  await loadPlans();
}

async function postAction(id: string, action: "pause" | "resume" | "end"): Promise<void> {
  await request(() => client.api.plans[":id"][action].$post({ param: { id }, json: { today: localDateOf() } }));
  if (action === "end") set(null);
  else await loadPlans();
}

export const pausePlan = (id: string) => postAction(id, "pause");
export const resumePlan = (id: string) => postAction(id, "resume");
export const endPlan = (id: string) => postAction(id, "end");

/** 某个计划某个月的日历 */
export function fetchCalendar(id: string, month: string): Promise<PlanCalendar> {
  return request(() => client.api.plans[":id"].calendar.$get({ query: { month, today: localDateOf() }, param: { id } }));
}

/** 已经结束的计划，新的在前 */
export function fetchHistory(): Promise<PlanView[]> {
  return request(() => client.api.plans.history.$get());
}

/**
 * 从计划入口练完一步后，先把今天的进度补上，大厅和"下一项"立刻就是新的。
 * 提前结束的那场不算完成这一步。
 */
export function noteStep(planId: string, step: number, early: boolean): void {
  if (early || !cache || cache.plan.id !== planId) return;
  set(withStep(cache, step));
}

function withStep(cur: CurrentPlan, step: number): CurrentPlan {
  const t = cur.today;
  const stepCounts = t.stepCounts.map((c, i) => (i === step ? c + 1 : c));
  const roundsDone = stepCounts.length ? Math.min(...stepCounts) : 0;
  const active = cur.plan.status === "active" && t.scheduled;
  return {
    plan: { ...cur.plan, roundsDone: cur.plan.roundsDone + Math.max(0, roundsDone - t.roundsDone) },
    today: { ...t, stepCounts, roundsDone, resumeStep: active && roundsDone < t.perDay ? Math.max(0, stepCounts.findIndex((c) => c === roundsDone)) : null },
  };
}

/**
 * 结算后"下一项"该去第几步。
 * 这一遍还没走完就去下一步；走完了，而今天还没练够遍数，就回到第一项再来一遍；否则今天不用再练。
 * 今天的进度不是这个计划的、或者不是今天的，就不给"再来一遍"的建议。
 */
export function nextStepOf(cur: CurrentPlan | null, index: number, stepsLength: number): number | null {
  if (index + 1 < stepsLength) return index + 1;
  const t = cur?.today;
  const fresh = cur && t && t.date === localDateOf();
  return fresh && cur.plan.status === "active" && t.scheduled && t.roundsDone < t.perDay ? 0 : null;
}

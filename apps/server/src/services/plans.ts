import { and, count, desc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import {
  defaultPlanOf,
  type CalendarDay,
  type CurrentPlan,
  type Phoria,
  type PlanInput,
  type PlanPatch,
  type PlanView,
  type SessionInput,
} from "@eye/shared";
import type { Db } from "../db/client.ts";
import { planDays, planRevisions, plans, trainingSessions, type Plan, type PlanRevision } from "../db/schema.ts";
import { ApiError } from "../http/errors.ts";

const DAY = 86_400_000;

/** 某个日历日是星期几，0 表示周日 */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** 日期是否真实存在。2026-02-30 这种会被自动进位，所以还要检查转回去还是不是同一天 */
export function isRealDate(date: string): boolean {
  const t = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === date;
}

/** 某个月的所有日历日 */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/** 一天的归天由设备决定。设备报上来的"今天"要和服务器的时间对得上，相差不超过一天 */
export function checkToday(today: string): string {
  if (!isRealDate(today)) throw new ApiError(400, "invalid", "提交的内容有误", { today: "设备上的日期不对" });
  const server = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  if (Math.abs(Date.parse(`${today}T00:00:00Z`) - server) > DAY) throw new ApiError(400, "invalid", "提交的内容有误", { today: "设备上的日期和服务器差得太远" });
  return today;
}

/** 练习日去重排序；没填集合负荷的步骤不带这个字段 */
export function normalizePlan(input: PlanInput): PlanInput {
  return {
    ...input,
    steps: input.steps.map((s) => (s.load ? { gameId: s.gameId, load: s.load } : { gameId: s.gameId })),
    weekdays: [...new Set(input.weekdays)].sort((a, b) => a - b),
  };
}

const sameNumbers = (a: number[], b: number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

async function roundsTotal(db: Db, planId: string): Promise<number> {
  const [row] = await db.select({ total: sql<number>`coalesce(sum(${planDays.roundsDone}), 0)::int` }).from(planDays).where(eq(planDays.planId, planId));
  return row.total;
}

async function toView(db: Db, p: Plan): Promise<PlanView> {
  return {
    id: p.id,
    seq: p.seq,
    name: p.name,
    steps: p.steps,
    perDay: p.perDay,
    weekdays: p.weekdays,
    totalTarget: p.totalTarget,
    status: p.status,
    startsOn: p.startsOn,
    endsOn: p.endsOn,
    endReason: p.endReason,
    roundsDone: await roundsTotal(db, p.id),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

async function ownedPlan(db: Db, userId: string, planId: string): Promise<Plan> {
  const [plan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .limit(1);
  if (!plan) throw new ApiError(404, "not_found", "没有这个计划");
  return plan;
}

async function activeOrPaused(db: Db, userId: string): Promise<Plan | null> {
  const [plan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, userId), inArray(plans.status, ["active", "paused"])))
    .orderBy(desc(plans.seq))
    .limit(1);
  return plan ?? null;
}

async function addRevision(db: Db, planId: string, fromDate: string, rules: { steps: PlanInput["steps"]; perDay: number; weekdays: number[] }): Promise<void> {
  await db.insert(planRevisions).values({ planId, fromDate, ...rules });
}

/** 某个日期生效的版本 */
async function revisionOn(db: Db, planId: string, date: string): Promise<PlanRevision | null> {
  const [rev] = await db
    .select()
    .from(planRevisions)
    .where(and(eq(planRevisions.planId, planId), lte(planRevisions.fromDate, date)))
    .orderBy(desc(planRevisions.fromDate), desc(planRevisions.id))
    .limit(1);
  return rev ?? null;
}

/** 某一天每一步完成了几次。提前结束的那场不算 */
async function stepCounts(db: Db, planId: string, userId: string, date: string, steps: number): Promise<number[]> {
  const rows = await db
    .select({ step: trainingSessions.planStep, n: count() })
    .from(trainingSessions)
    .where(
      and(
        eq(trainingSessions.planId, planId),
        eq(trainingSessions.userId, userId),
        eq(trainingSessions.localDate, date),
        eq(trainingSessions.early, false),
        isNotNull(trainingSessions.planStep),
      ),
    )
    .groupBy(trainingSessions.planStep);
  const byStep = new Map(rows.map((r) => [r.step as number, r.n]));
  return Array.from({ length: steps }, (_, i) => byStep.get(i) ?? 0);
}

/** 一遍 = 每一步都完成了；所以完成几遍取各步次数的最小值 */
const roundsOf = (counts: number[]): number => (counts.length ? Math.min(...counts) : 0);

/** 插入一个计划，序号接着这个人已有的往后排，并记下第一个版本。可以在注册的事务里调用 */
export async function insertPlan(db: Db, userId: string, raw: PlanInput, startsOn: string): Promise<Plan> {
  const input = normalizePlan(raw);
  const [{ next }] = await db.select({ next: sql<number>`coalesce(max(${plans.seq}), 0) + 1` }).from(plans).where(eq(plans.userId, userId));
  const [plan] = await db
    .insert(plans)
    .values({ ...input, userId, seq: next, status: "active", startsOn, updatedAt: new Date() })
    .returning();
  await addRevision(db, plan.id, startsOn, input);
  return plan;
}

/** 新账号默认得到的计划，按隐斜类型给（还没确定的得到两边都练的「基础流程」） */
export function createDefaultPlan(db: Db, userId: string, phoria: Phoria | null): Promise<Plan> {
  return insertPlan(db, userId, defaultPlanOf(phoria), new Date().toISOString().slice(0, 10));
}

/** 新开一个计划。同一时间只能有一个进行中的 */
export async function createPlan(db: Db, userId: string, input: PlanInput, today: string): Promise<PlanView> {
  if (await activeOrPaused(db, userId)) throw new ApiError(409, "plan_exists", "已经有一个进行中的计划，先结束它再开新的");
  return toView(db, await insertPlan(db, userId, input, today));
}

/** 进行中的计划和今天在它上面的进度。没有进行中的计划时是 null */
export async function currentPlan(db: Db, userId: string, today: string): Promise<CurrentPlan | null> {
  const plan = await activeOrPaused(db, userId);
  if (!plan) return null;
  const rev = await revisionOn(db, plan.id, today);
  const scheduled = plan.status === "active" && !!rev?.weekdays.includes(weekdayOf(today));
  const counts = await stepCounts(db, plan.id, userId, today, rev?.steps.length ?? plan.steps.length);
  const roundsDone = roundsOf(counts);
  const perDay = rev?.perDay ?? plan.perDay;
  // 下一遍里第一个还没完成的步骤。休息日或暂停时不提示今天该练什么
  const resumeStep = plan.status === "active" && scheduled && roundsDone < perDay ? Math.max(0, counts.findIndex((c) => c === roundsDone)) : null;
  return { plan: await toView(db, plan), today: { date: today, roundsDone, perDay, scheduled, stepCounts: counts, resumeStep } };
}

/** 已经结束的计划，新的在前 */
export async function planHistory(db: Db, userId: string): Promise<PlanView[]> {
  const rows = await db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, userId), eq(plans.status, "ended")))
    .orderBy(desc(plans.seq));
  return Promise.all(rows.map((r) => toView(db, r)));
}

/**
 * 修改计划。步骤、每日目标、练习日变了就记一个从今天起生效的新版本——过去的日子按当时的规则算，不受影响。
 */
export async function updatePlan(db: Db, userId: string, planId: string, patch: PlanPatch, today: string): Promise<PlanView> {
  const plan = await ownedPlan(db, userId, planId);
  if (plan.status === "ended") throw new ApiError(409, "plan_ended", "这个计划已经结束了，不能再改");
  const next = normalizePlan({
    name: patch.name ?? plan.name,
    steps: patch.steps ?? plan.steps,
    perDay: patch.perDay ?? plan.perDay,
    weekdays: patch.weekdays ?? plan.weekdays,
    totalTarget: patch.totalTarget === undefined ? plan.totalTarget : patch.totalTarget,
  });
  const rulesChanged =
    JSON.stringify(next.steps) !== JSON.stringify(plan.steps) || next.perDay !== plan.perDay || !sameNumbers(next.weekdays, plan.weekdays);
  const [updated] = await db.update(plans).set({ ...next, updatedAt: new Date() }).where(eq(plans.id, plan.id)).returning();
  // 暂停中改了规则：版本按"暂停"记，恢复的时候再用新的练习日
  if (rulesChanged) await addRevision(db, plan.id, today, { steps: next.steps, perDay: next.perDay, weekdays: plan.status === "paused" ? [] : next.weekdays });
  await maybeAutoEnd(db, updated.id, today);
  // 总目标可能刚好达成，状态要重新读
  return toView(db, await ownedPlan(db, userId, planId));
}

/** 暂停：暂停期间日历显示为休息日，大厅也不再提示今天该练什么 */
export async function pausePlan(db: Db, userId: string, planId: string, today: string): Promise<PlanView> {
  const plan = await ownedPlan(db, userId, planId);
  if (plan.status !== "active") throw new ApiError(409, "plan_state", plan.status === "ended" ? "这个计划已经结束了" : "计划已经在暂停中");
  const [updated] = await db.update(plans).set({ status: "paused", updatedAt: new Date() }).where(eq(plans.id, plan.id)).returning();
  await addRevision(db, plan.id, today, { steps: plan.steps, perDay: plan.perDay, weekdays: [] });
  return toView(db, updated);
}

export async function resumePlan(db: Db, userId: string, planId: string, today: string): Promise<PlanView> {
  const plan = await ownedPlan(db, userId, planId);
  if (plan.status !== "paused") throw new ApiError(409, "plan_state", plan.status === "ended" ? "这个计划已经结束了" : "计划没在暂停中");
  const [updated] = await db.update(plans).set({ status: "active", updatedAt: new Date() }).where(eq(plans.id, plan.id)).returning();
  await addRevision(db, plan.id, today, { steps: plan.steps, perDay: plan.perDay, weekdays: plan.weekdays });
  return toView(db, updated);
}

/** 手动结束计划 */
export async function endPlan(db: Db, userId: string, planId: string, today: string): Promise<PlanView> {
  const plan = await ownedPlan(db, userId, planId);
  if (plan.status === "ended") return toView(db, plan);
  const [updated] = await db.update(plans).set({ status: "ended", endsOn: today, endReason: "manual", updatedAt: new Date() }).where(eq(plans.id, plan.id)).returning();
  return toView(db, updated);
}

/**
 * 上报的记录里带着计划时，核对它确实是这个计划的这一步：计划属于这个人、当天有生效的版本、
 * 步骤号对得上、游戏也对得上。对不上的当作自由练习。
 */
export async function linkPlanSessions(db: Db, userId: string, sessions: SessionInput[]): Promise<SessionInput[]> {
  const planIds = [...new Set(sessions.map((s) => s.planId).filter((id): id is string => !!id))];
  if (!planIds.length) return sessions;
  const owned = new Set((await db.select({ id: plans.id }).from(plans).where(and(eq(plans.userId, userId), inArray(plans.id, planIds)))).map((p) => p.id));
  const revisions = new Map<string, PlanRevision | null>();
  return Promise.all(
    sessions.map(async (s) => {
      const unlinked: SessionInput = { ...s, planId: null, planStep: null };
      if (!s.planId || !owned.has(s.planId)) return unlinked;
      const key = `${s.planId}:${s.localDate}`;
      if (!revisions.has(key)) revisions.set(key, await revisionOn(db, s.planId, s.localDate));
      const rev = revisions.get(key);
      const step = rev?.steps[s.planStep ?? -1];
      return rev && step && step.gameId === s.gameId ? s : unlinked;
    }),
  );
}

/** 累计遍数达到总目标时自动结束 */
async function maybeAutoEnd(db: Db, planId: string, date: string): Promise<void> {
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId));
  if (!plan || plan.status === "ended" || !plan.totalTarget) return;
  if ((await roundsTotal(db, planId)) < plan.totalTarget) return;
  await db.update(plans).set({ status: "ended", endsOn: date, endReason: "target", updatedAt: new Date() }).where(eq(plans.id, planId));
}

/**
 * 重算某个计划在某一天完成了几遍并记下来。完成情况只在发生时记，只增不减：
 * 之后改了步骤，或者别的日期的记录补传上来，都不会改动这一天的记录。
 */
export async function recountPlanDay(db: Db, planId: string, userId: string, date: string): Promise<void> {
  const rev = await revisionOn(db, planId, date);
  if (!rev) return;
  const counts = await stepCounts(db, planId, userId, date, rev.steps.length);
  const rounds = roundsOf(counts);
  const steps = counts.filter((c) => c > 0).length;
  await db
    .insert(planDays)
    .values({ planId, localDate: date, roundsDone: rounds, stepsDone: steps, target: rev.perDay })
    .onConflictDoUpdate({
      target: [planDays.planId, planDays.localDate],
      set: {
        roundsDone: sql`greatest(${planDays.roundsDone}, excluded.rounds_done)`,
        stepsDone: sql`greatest(${planDays.stepsDone}, excluded.steps_done)`,
        updatedAt: new Date(),
      },
    });
  await maybeAutoEnd(db, planId, date);
}

/** 某个月的日历：每天是完成、部分完成、没练、休息日、还没到，还是不在计划的日期范围内 */
export async function calendarFor(db: Db, userId: string, planId: string, month: string, today: string): Promise<{ month: string; days: CalendarDay[] }> {
  const plan = await ownedPlan(db, userId, planId);
  const dates = monthDays(month);
  const first = dates[0];
  const last = dates[dates.length - 1];

  const facts = new Map((await db.select().from(planDays).where(and(eq(planDays.planId, plan.id), gte(planDays.localDate, first), lte(planDays.localDate, last)))).map((f) => [f.localDate, f]));
  const revisions = await db
    .select()
    .from(planRevisions)
    .where(and(eq(planRevisions.planId, plan.id), lte(planRevisions.fromDate, last)))
    .orderBy(planRevisions.fromDate, planRevisions.id);
  const revisionOnDate = (date: string): PlanRevision | null => {
    let found: PlanRevision | null = null;
    for (const r of revisions) if (r.fromDate <= date) found = r;
    return found;
  };

  const days = dates.map((date): CalendarDay => {
    if (date < plan.startsOn || (plan.endsOn && date > plan.endsOn)) return { date, state: "out", rounds: 0 };
    const fact = facts.get(date);
    const rounds = fact?.roundsDone ?? 0;
    // 练过就看练了几遍，哪怕那天是休息日
    if (fact && rounds > 0) return { date, state: rounds >= fact.target ? "full" : "partial", rounds };
    // 做了几步但一遍都没完成
    if (fact && fact.stepsDone > 0) return { date, state: "partial", rounds };
    if (!revisionOnDate(date)?.weekdays.includes(weekdayOf(date))) return { date, state: "rest", rounds };
    // 今天还没过完，算"还没到"
    return { date, state: date >= today ? "upcoming" : "missed", rounds };
  });
  return { month, days };
}

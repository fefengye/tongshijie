import { and, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { ExportBundle, GameStat, PlanExport, SessionBatch, SessionInput, SessionPage, SessionQuery, SessionView, SeriesPoint, Stats } from "@eye/shared";
import type { Db } from "../db/client.ts";
import { planDays, planRevisions, plans, trainingSessions, type Plan, type TrainingSession, type User, type UserSettings } from "../db/schema.ts";
import { ApiError } from "../http/errors.ts";
import { toGlasses, toProfile } from "./account.ts";
import { linkPlanSessions, recountPlanDay } from "./plans.ts";

const DAY = 86_400_000;
/** 走势图最多给多少个点 */
const MAX_POINTS = 400;

/** JSONB 里的值取出来是文本；只有长得像数字的才参与计算，避免强转报错 */
const NUMBER_TEXT = /^[+-]?\d+(\.\d+)?([eE][-+]?\d+)?$/;

const toView = (r: TrainingSession): SessionView => ({
  id: r.id,
  gameId: r.gameId,
  endedAt: r.endedAt.toISOString(),
  localDate: r.localDate,
  seconds: r.seconds,
  score: r.score,
  metrics: r.metrics,
  options: r.options,
  early: r.early,
  planId: r.planId,
  planStep: r.planStep,
  imported: r.imported,
});

/**
 * 格式之外的检查：时间不能在未来，设备本地日期必须和结束时间对得上。
 * 有问题时指出是第几条。
 */
export function checkSessions(sessions: SessionInput[]): void {
  const now = Date.now();
  sessions.forEach((s, i) => {
    const bad = (message: string) => new ApiError(400, "invalid", "提交的内容有误", { sessions: `第 ${i + 1} 条：${message}` });
    if (s.endedAt > now + 5 * 60_000) throw bad("结束时间在未来");
    if (s.endedAt < Date.UTC(2020, 0, 1)) throw bad("结束时间太早");
    const local = Date.parse(`${s.localDate}T00:00:00Z`);
    // 2026-02-30 这种不存在的日期会被自动进位，所以还要检查转回去还是不是同一天
    if (Number.isNaN(local) || new Date(local).toISOString().slice(0, 10) !== s.localDate) throw bad("日期不存在");
    const utcDate = Date.parse(`${new Date(s.endedAt).toISOString().slice(0, 10)}T00:00:00Z`);
    if (Math.abs(local - utcDate) > DAY) throw bad("日期和结束时间对不上");
  });
}

/** 保存一批训练记录。已经在库里的（同一个人、同一个 id）跳过，返回新存了几条 */
export async function saveSessions(db: Db, userId: string, batch: SessionBatch): Promise<number> {
  // 带着计划的记录先核对：对不上的当作自由练习
  const checked = await linkPlanSessions(db, userId, batch.sessions);
  const rows = checked.map((s) => ({
    id: s.id,
    userId,
    gameId: s.gameId,
    endedAt: new Date(s.endedAt),
    localDate: s.localDate,
    seconds: s.seconds,
    score: s.score,
    metrics: s.metrics,
    options: s.options ?? {},
    early: s.early ?? false,
    planId: s.planId ?? null,
    planStep: s.planStep ?? null,
    settingsSnapshot: s.settingsSnapshot ?? null,
    appVersion: s.appVersion ?? null,
    imported: batch.imported ?? false,
  }));
  const inserted = await db
    .insert(trainingSessions)
    .values(rows)
    .onConflictDoNothing({ target: [trainingSessions.userId, trainingSessions.id] })
    .returning({ id: trainingSessions.id });

  // 新存进去的计划内记录：重算那一天完成了几遍（提前结束的那场不算）
  const saved = new Set(inserted.map((r) => r.id));
  const touched = new Map<string, { planId: string; date: string }>();
  for (const s of checked) {
    if (saved.has(s.id) && s.planId && !s.early) touched.set(`${s.planId}:${s.localDate}`, { planId: s.planId, date: s.localDate });
  }
  for (const { planId, date } of touched.values()) await recountPlanDay(db, planId, userId, date);
  return inserted.length;
}

/** 翻页位置：上一页最后一条的"结束时间毫秒.id" */
const cursorOf = (r: TrainingSession): string => `${r.endedAt.getTime()}.${r.id}`;

function parseCursor(raw: string): { at: Date; id: string } | null {
  const m = /^(\d{12,16})\.([0-9a-f-]{36})$/.exec(raw);
  return m ? { at: new Date(Number(m[1])), id: m[2] } : null;
}

/** 按结束时间从新到旧取一页。cursor 是上一页最后一条的位置 */
export async function listSessions(db: Db, userId: string, q: SessionQuery): Promise<SessionPage> {
  const where = and(
    eq(trainingSessions.userId, userId),
    q.game ? eq(trainingSessions.gameId, q.game) : undefined,
    q.kind === "plan" ? isNotNull(trainingSessions.planId) : q.kind === "free" ? isNull(trainingSessions.planId) : undefined,
  );
  let cursor: ReturnType<typeof parseCursor> = null;
  if (q.cursor) {
    cursor = parseCursor(q.cursor);
    if (!cursor) throw new ApiError(400, "invalid", "提交的内容有误", { cursor: "翻页位置不对" });
  }
  const rows = await db
    .select()
    .from(trainingSessions)
    .where(
      cursor
        ? and(where, sql`(${trainingSessions.endedAt}, ${trainingSessions.id}) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`)
        : where,
    )
    .orderBy(desc(trainingSessions.endedAt), desc(trainingSessions.id))
    .limit(q.limit + 1);
  const more = rows.length > q.limit;
  const items = more ? rows.slice(0, q.limit) : rows;
  return { sessions: items.map(toView), next: more ? cursorOf(items[items.length - 1]) : null };
}

/** 点太多时等间隔抽稀，始终保留第一个和最后一个点 */
export function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max || max < 2) return items;
  const picked: T[] = [];
  for (let i = 0; i < max - 1; i++) picked.push(items[Math.round((i * (items.length - 1)) / (max - 1))]);
  picked.push(items[items.length - 1]);
  return picked;
}

/** 某个游戏的某个指标随时间的变化，按结束时间升序 */
export async function seriesFor(db: Db, userId: string, gameId: string, metric: string): Promise<SeriesPoint[]> {
  const rows = await db.execute<{ at: Date; value: number | null }>(sql`
    select s.ended_at as at,
           (case when s.metrics ->> ${metric} ~ ${NUMBER_TEXT.source} then (s.metrics ->> ${metric})::float8 end) as value
    from training_sessions s
    where s.user_id = ${userId} and s.game_id = ${gameId}
    order by s.ended_at, s.received_at, s.id`);
  return thin(
    rows.rows.flatMap((r) => (r.value === null ? [] : [{ at: new Date(r.at).getTime(), value: r.value }])),
    MAX_POINTS,
  );
}

/** 大厅和游戏起点要用的汇总 */
export async function statsFor(db: Db, userId: string): Promise<Stats> {
  const mine = eq(trainingSessions.userId, userId);
  const since = new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10);

  const [totals] = await db
    .select({ count: sql<number>`count(*)::int`, seconds: sql<number>`coalesce(sum(${trainingSessions.seconds}), 0)::int` })
    .from(trainingSessions)
    .where(mine);

  const dayRows = await db
    .selectDistinct({ localDate: trainingSessions.localDate })
    .from(trainingSessions)
    .where(mine)
    .orderBy(trainingSessions.localDate);

  const perDayRows = await db
    .select({
      localDate: trainingSessions.localDate,
      count: sql<number>`count(*)::int`,
      seconds: sql<number>`sum(${trainingSessions.seconds})::int`,
    })
    .from(trainingSessions)
    .where(and(mine, gte(trainingSessions.localDate, since)))
    .groupBy(trainingSessions.localDate);

  // 每个游戏最近的一场
  const lastRows = await db
    .selectDistinctOn([trainingSessions.gameId], {
      gameId: trainingSessions.gameId,
      endedAt: trainingSessions.endedAt,
      metrics: trainingSessions.metrics,
    })
    .from(trainingSessions)
    .where(mine)
    .orderBy(trainingSessions.gameId, desc(trainingSessions.endedAt), desc(trainingSessions.receivedAt), desc(trainingSessions.id));

  // 每个游戏每个指标的历史最大值，和不算 0 的历史最小值
  const numText = sql<number | null>`(case when m.value ~ ${NUMBER_TEXT.source} then m.value::float8 end)`;
  const bestRows = await db.execute<{ game_id: string; key: string; max: number | null; min: number | null }>(sql`
    select s.game_id, m.key, max(${numText}) as max, min(${numText}) filter (where ${numText} > 0) as min
    from training_sessions s, jsonb_each_text(s.metrics) as m(key, value)
    where s.user_id = ${userId}
    group by s.game_id, m.key`);

  const byGame: Record<string, GameStat> = {};
  for (const r of lastRows) byGame[r.gameId] = { last: { endedAt: r.endedAt.toISOString(), metrics: r.metrics }, best: {} };
  for (const r of bestRows.rows) {
    const game = (byGame[r.game_id] ??= { last: null, best: {} });
    if (r.max !== null) game.best[r.key] = { max: r.max, min: r.min };
  }

  return {
    count: totals.count,
    seconds: totals.seconds,
    days: dayRows.map((r) => r.localDate),
    perDay: Object.fromEntries(perDayRows.map((r) => [r.localDate, { count: r.count, seconds: r.seconds }])),
    byGame,
  };
}

/** 这个人的全部计划：每个带上每天的完成情况和历次版本 */
async function exportPlans(db: Db, userId: string): Promise<PlanExport[]> {
  const rows = await db.select().from(plans).where(eq(plans.userId, userId)).orderBy(plans.seq);
  if (!rows.length) return [];
  const ids = rows.map((p) => p.id);
  const days = await db.select().from(planDays).where(inArray(planDays.planId, ids));
  const revisions = await db.select().from(planRevisions).where(inArray(planRevisions.planId, ids)).orderBy(planRevisions.fromDate, planRevisions.id);
  return rows.map((p) => {
    const mine = days.filter((d) => d.planId === p.id);
    return {
      ...toPlanExport(p),
      roundsDone: mine.reduce((sum, d) => sum + d.roundsDone, 0),
      days: mine.map((d) => ({ date: d.localDate, roundsDone: d.roundsDone, stepsDone: d.stepsDone, target: d.target })),
      revisions: revisions.filter((r) => r.planId === p.id).map((r) => ({ fromDate: r.fromDate, steps: r.steps, perDay: r.perDay, weekdays: r.weekdays })),
    };
  });
}

/** 计划本身的信息，不含每天的完成情况（由调用方填上） */
const toPlanExport = (p: Plan): Omit<PlanExport, "days" | "revisions"> => ({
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
  roundsDone: 0,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

/** 导出这个人的全部数据 */
export async function exportAll(db: Db, user: User, settings: UserSettings): Promise<ExportBundle> {
  const rows = await db
    .select()
    .from(trainingSessions)
    .where(eq(trainingSessions.userId, user.id))
    .orderBy(trainingSessions.endedAt, trainingSessions.id);
  return {
    exportedAt: new Date().toISOString(),
    format: "eye-exercise-export",
    version: 1,
    user: toProfile(user),
    settings: toGlasses(settings),
    sessions: rows.map(toView),
    plans: await exportPlans(db, user.id),
  };
}

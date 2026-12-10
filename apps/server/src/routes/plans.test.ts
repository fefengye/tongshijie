import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import type { CalendarDay, PlanInput, SessionInput } from "@eye/shared";
import { planRevisions, plans } from "../db/schema.ts";
import { weekdayOf } from "../services/plans.ts";
import { Browser, createInvite, json, makeApp, resetDb } from "../../test/helpers.ts";

const p2 = (n: number) => String(n).padStart(2, "0");

const localDateOf = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
const today = () => localDateOf(Date.now());
/** 某个日历日往前 n 天 */
const daysBefore = (date: string, n: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  return localDateOf(new Date(y, m - 1, d - n, 12).getTime());
};
/** 某个日历日中午的时间戳。还没到中午的日子（也就是今天上午跑测试时）取一分钟前：结束时间落在未来的记录会被服务端拒收 */
const noonOf = (date: string): number => {
  const [y, m, d] = date.split("-").map(Number);
  return Math.min(new Date(y, m - 1, d, 12).getTime(), Date.now() - 60_000);
};
const monthOf = (date: string): string => date.slice(0, 7);

/** 默认计划的四个步骤 */
const STEPS = ["trace-lines", "hold-converge", "vergence-range", "near-balls"];

function session(gameId: string, planId: string, step: number, date = today(), over: Partial<SessionInput> = {}): SessionInput {
  return {
    id: randomUUID(),
    gameId,
    endedAt: noonOf(date),
    localDate: date,
    seconds: 120,
    score: 90,
    metrics: {},
    planId,
    planStep: step,
    ...over,
  };
}

let ctx: Awaited<ReturnType<typeof makeApp>> | null = null;

beforeEach(async () => {
  await ctx?.pool.end();
  ctx = await makeApp();
  await resetDb(ctx.db);
});

afterAll(async () => {
  await ctx?.pool.end();
});

const app = () => ctx!.app;

/** 注册一个账号。默认是外隐斜，这样自带的计划就是上面那四个步骤 */
async function signUp(email = "a@example.com", phoria: "exo" | "eso" | null = "exo"): Promise<Browser> {
  const b = new Browser(app());
  expect((await b.post("/api/auth/register", { email, password: "pupil-train-88", inviteCode: await createInvite(ctx!.db), phoria })).status).toBe(201);
  return b;
}

const current = async (b: Browser) => json(await b.get(`/api/plans/current?today=${today()}`));
const upload = (b: Browser, sessions: SessionInput[]) => b.post("/api/sessions", { sessions });

/** 把一个计划的所有步骤按顺序各练一场（正常结束），也就是完整的一遍 */
const playRound = (b: Browser, planId: string, date = today()) =>
  upload(
    b,
    STEPS.map((gameId, step) => session(gameId, planId, step, date)),
  );

const calendar = async (b: Browser, planId: string, month: string): Promise<Record<string, CalendarDay>> =>
  Object.fromEntries(((await json(await b.get(`/api/plans/${planId}/calendar?month=${month}&today=${today()}`))).days as CalendarDay[]).map((d) => [d.date, d]));

/** 把计划的开张日期和第一个版本都挪到几天前，用来造出"过去的日子" */
async function backdate(planId: string, days: number, weekdays?: number[]): Promise<void> {
  const start = daysBefore(today(), days);
  await ctx!.db.update(plans).set({ startsOn: start, ...(weekdays ? { weekdays } : {}) }).where(eq(plans.id, planId));
  await ctx!.db.update(planRevisions).set({ fromDate: start, ...(weekdays ? { weekdays } : {}) }).where(eq(planRevisions.planId, planId));
}

describe("默认计划", () => {
  const stepIds = (res: Record<string, unknown>) => (res.plan as { steps: Array<{ gameId: string }> }).steps.map((s) => s.gameId);

  test("外隐斜的新账号自带「外隐斜日常流程」，今天该从第一步开始", async () => {
    const b = await signUp();
    const res = await current(b);
    expect(res.plan).toMatchObject({ seq: 1, name: "外隐斜日常流程", status: "active", perDay: 1, totalTarget: null, startsOn: today() });
    expect(stepIds(res)).toEqual(STEPS);
    expect(res.today).toMatchObject({ date: today(), roundsDone: 0, scheduled: true, stepCounts: [0, 0, 0, 0], resumeStep: 0 });
  });

  test("内隐斜的新账号自带「内隐斜日常流程」：中间那一步换成散开保持", async () => {
    const res = await current(await signUp("eso@example.com", "eso"));
    expect(res.plan).toMatchObject({ seq: 1, name: "内隐斜日常流程", status: "active", startsOn: today() });
    expect(stepIds(res)).toEqual(["trace-lines", "hold-diverge", "vergence-range", "near-balls"]);
  });

  test("没选隐斜类型的新账号自带「基础流程」，不偏向哪一个方向", async () => {
    const res = await current(await signUp("unset@example.com", null));
    expect(res.plan).toMatchObject({ seq: 1, name: "基础流程", status: "active", startsOn: today() });
    expect(stepIds(res)).toEqual(["trace-lines", "vergence-range", "near-balls"]);
    expect(res.today).toMatchObject({ stepCounts: [0, 0, 0], resumeStep: 0 });
  });
});

describe("遍数", () => {
  test("每一步都完成才算一遍；接着该练的是下一遍里第一个没完成的步骤", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    await upload(b, [session(STEPS[0], plan.id, 0), session(STEPS[1], plan.id, 1)]);
    expect((await current(b)).today).toMatchObject({ roundsDone: 0, stepCounts: [1, 1, 0, 0], resumeStep: 2 });

    // 提前结束的那场不算完成这一步
    await upload(b, [session(STEPS[2], plan.id, 2, today(), { early: true })]);
    expect((await current(b)).today).toMatchObject({ roundsDone: 0, stepCounts: [1, 1, 0, 0], resumeStep: 2 });

    await upload(b, [session(STEPS[2], plan.id, 2), session(STEPS[3], plan.id, 3)]);
    expect((await current(b)).today).toMatchObject({ roundsDone: 1, stepCounts: [1, 1, 1, 1], resumeStep: null });
    expect((await current(b)).plan).toMatchObject({ roundsDone: 1 });
  });

  test("每日目标 2 遍时，每一步都要完成两次", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    expect((await b.patch(`/api/plans/${plan.id}`, { perDay: 2, today: today() })).status).toBe(200);
    await playRound(b, plan.id);
    expect((await current(b)).today).toMatchObject({ roundsDone: 1, perDay: 2, stepCounts: [1, 1, 1, 1], resumeStep: 0 });
    await playRound(b, plan.id);
    expect((await current(b)).today).toMatchObject({ roundsDone: 2, perDay: 2, stepCounts: [2, 2, 2, 2], resumeStep: null });
  });

  test("同一场重复上报不会重复计数", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    const again = session(STEPS[0], plan.id, 0);
    await upload(b, [again]);
    await upload(b, [again]);
    expect((await current(b)).today).toMatchObject({ stepCounts: [1, 0, 0, 0] });
  });

  test("同一个游戏在计划里出现两次时，两步各自独立计算", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    await b.patch(`/api/plans/${plan.id}`, { steps: [{ gameId: "trace-lines" }, { gameId: "trace-lines", load: 4 }], today: today() });
    await upload(b, [session("trace-lines", plan.id, 0, today(), { options: {} }), session("trace-lines", plan.id, 1, today(), { options: { load: 4 } })]);
    const res = await current(b);
    expect(res.today).toMatchObject({ roundsDone: 1, stepCounts: [1, 1] });
    expect((res.plan as { steps: unknown[] }).steps).toEqual([{ gameId: "trace-lines" }, { gameId: "trace-lines", load: 4 }]);
  });
});

describe("修改只影响之后", () => {
  test("改步骤之前完成的日子保持原样；改了之后按新步骤算", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    await backdate(plan.id, 2);
    const yesterday = daysBefore(today(), 1);
    await playRound(b, plan.id, yesterday);
    expect((await calendar(b, plan.id, monthOf(yesterday)))[yesterday].state).toBe("full");

    const res = await b.patch(`/api/plans/${plan.id}`, { steps: [{ gameId: "trace-lines" }, { gameId: "near-balls" }], today: today() });
    expect(res.status).toBe(200);
    expect(((await json(res)) as { steps: unknown[] }).steps).toHaveLength(2);

    // 昨天还是完成了一遍；今天按新的两步算
    expect((await calendar(b, plan.id, monthOf(yesterday)))[yesterday]).toMatchObject({ state: "full", rounds: 1 });
    await upload(b, [session("trace-lines", plan.id, 0), session("near-balls", plan.id, 1)]);
    expect((await current(b)).today).toMatchObject({ roundsDone: 1, stepCounts: [1, 1] });
    expect((await current(b)).plan).toMatchObject({ roundsDone: 2 });

    // 旧的步骤号已经不存在：带着旧步骤号上报的记录当作自由练习
    const old = session("near-balls", plan.id, 3);
    await upload(b, [old]);
    const list = (await json(await b.get("/api/sessions?limit=100"))).sessions as Array<{ id: string; planStep: number | null }>;
    expect(list.find((s) => s.id === old.id)?.planStep).toBeNull();
  });

  test("改练习日之后，之前的日子还按原来的练习日显示", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    await backdate(plan.id, 3);
    const twoDaysAgo = daysBefore(today(), 2);
    const notThisWeekday = [0, 1, 2, 3, 4, 5, 6].filter((w) => w !== weekdayOf(today()));
    await b.patch(`/api/plans/${plan.id}`, { weekdays: notThisWeekday, today: today() });
    // 改之前的那天仍然是练习日，而且没练
    expect((await calendar(b, plan.id, monthOf(twoDaysAgo)))[twoDaysAgo]).toMatchObject({ state: "missed" });
    // 改之后：今天不是练习日
    expect((await calendar(b, plan.id, monthOf(today())))[today()]).toMatchObject({ state: "rest" });
    expect((await current(b)).today).toMatchObject({ scheduled: false, resumeStep: null });
  });
});

describe("暂停、结束、历史", () => {
  test("暂停期间是休息日，大厅不再提示；恢复后接着算", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    const paused = await b.post(`/api/plans/${plan.id}/pause`, { today: today() });
    expect(await json(paused)).toMatchObject({ status: "paused" });
    expect((await current(b)).today).toMatchObject({ scheduled: false, resumeStep: null });
    expect((await calendar(b, plan.id, monthOf(today())))[today()]).toMatchObject({ state: "rest" });
    // 重复暂停被拒绝
    expect((await b.post(`/api/plans/${plan.id}/pause`, { today: today() })).status).toBe(409);

    await b.post(`/api/plans/${plan.id}/resume`, { today: today() });
    expect((await current(b)).today).toMatchObject({ scheduled: true, resumeStep: 0 });
    expect((await calendar(b, plan.id, monthOf(today())))[today()]).toMatchObject({ state: "upcoming" });
  });

  test("累计遍数达到总目标后自动结束；之后可以开新计划，序号加一", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    await b.patch(`/api/plans/${plan.id}`, { totalTarget: 2, today: today() });
    await playRound(b, plan.id);
    expect((await current(b)).plan).toMatchObject({ status: "active", roundsDone: 1 });
    await playRound(b, plan.id);
    // 达成后自动结束，也就不再有进行中的计划了；结果从历史里看
    expect(await current(b)).toBeNull();
    expect(await json(await b.get("/api/plans/history"))).toMatchObject([{ seq: 1, status: "ended", endReason: "target", endsOn: today(), roundsDone: 2 }]);

    // 已经结束的计划不能再改
    expect((await b.patch(`/api/plans/${plan.id}`, { name: "改名", today: today() })).status).toBe(409);

    const next: PlanInput = { name: "第二阶段", steps: [{ gameId: "ring-depth" }], perDay: 1, weekdays: [1, 3, 5], totalTarget: null };
    const created = await b.post(`/api/plans?today=${today()}`, next);
    expect(created.status).toBe(201);
    expect(await json(created)).toMatchObject({ seq: 2, name: "第二阶段", status: "active" });
    expect((await current(b)).plan).toMatchObject({ seq: 2 });
  });

  test("手动结束计划", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    expect(await json(await b.post(`/api/plans/${plan.id}/end`, { today: today() }))).toMatchObject({ status: "ended", endReason: "manual", endsOn: today() });
    expect(await current(b)).toBeNull();
  });

  test("同一时间只能有一个进行中的计划", async () => {
    const b = await signUp();
    const res = await b.post(`/api/plans?today=${today()}`, { name: "另一个", steps: [{ gameId: "ring-depth" }], perDay: 1, weekdays: [0], totalTarget: null });
    expect(res.status).toBe(409);
    expect((await json(res)).error).toMatchObject({ code: "plan_exists" });
  });
});

describe("日历", () => {
  test("每天的状态：完成、部分完成、没练、休息日、还没到、不在范围内", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    // 计划从 6 天前开始；3 天前不是练习日
    const three = daysBefore(today(), 3);
    await backdate(plan.id, 6, [0, 1, 2, 3, 4, 5, 6].filter((w) => w !== weekdayOf(three)));

    // 昨天：完整一遍；前天：只做了两步；4 天前：什么都不做
    await playRound(b, plan.id, daysBefore(today(), 1));
    await upload(b, [session(STEPS[0], plan.id, 0, daysBefore(today(), 2)), session(STEPS[1], plan.id, 1, daysBefore(today(), 2))]);

    // 今天和 6 天前可能落在不同的月份，把两个月的合起来看
    const days = { ...(await calendar(b, plan.id, monthOf(today()))), ...(await calendar(b, plan.id, monthOf(daysBefore(today(), 6)))) };
    const state = (n: number) => days[daysBefore(today(), n)];

    expect(state(0)).toMatchObject({ state: "upcoming", rounds: 0 });
    expect(state(1)).toMatchObject({ state: "full", rounds: 1 });
    expect(state(2)).toMatchObject({ state: "partial", rounds: 0 });
    expect(state(3)).toMatchObject({ state: "rest" });
    expect(state(4)).toMatchObject({ state: "missed" });
    // 5 天前和 6 天前（计划开始那天）都是练习日但没练
    expect(state(5)).toMatchObject({ state: "missed" });
    expect(state(6)).toMatchObject({ state: "missed" });
    expect(state(7)).toMatchObject({ state: "out" });
  });
});

describe("防护", () => {
  test("不能查看或修改别人的计划", async () => {
    const a = await signUp("a@example.com");
    const b = await signUp("b@example.com");
    const { plan } = (await current(a)) as { plan: { id: string } };
    expect((await b.get(`/api/plans/${plan.id}/calendar?month=${monthOf(today())}&today=${today()}`)).status).toBe(404);
    expect((await b.patch(`/api/plans/${plan.id}`, { name: "偷改", today: today() })).status).toBe(404);
    expect((await b.post(`/api/plans/${plan.id}/end`, { today: today() })).status).toBe(404);
    expect((await current(a)).plan).toMatchObject({ name: "外隐斜日常流程", status: "active" });
  });

  test("设备上的今天要和服务器的时间对得上", async () => {
    const b = await signUp();
    expect((await b.get("/api/plans/current?today=2020-01-01")).status).toBe(400);
    expect((await b.post(`/api/plans?today=2020-01-01`, { name: "x", steps: [{ gameId: "ring-depth" }], perDay: 1, weekdays: [0], totalTarget: null })).status).toBe(400);
  });

  test("内容不合规的计划被拒绝", async () => {
    const b = await signUp();
    const { plan } = (await current(b)) as { plan: { id: string } };
    const noSteps = await b.patch(`/api/plans/${plan.id}`, { steps: [], today: today() });
    expect(noSteps.status).toBe(400);
    expect((await json(noSteps)).error).toMatchObject({ fields: { steps: "至少要有一个步骤" } });
    const noName = await b.patch(`/api/plans/${plan.id}`, { name: "   ", today: today() });
    expect((await json(noName)).error).toMatchObject({ fields: { name: "请给计划起个名字" } });
  });

  test("没登录不能访问", async () => {
    const b = new Browser(app());
    expect((await b.get(`/api/plans/current?today=${today()}`)).status).toBe(401);
  });
});

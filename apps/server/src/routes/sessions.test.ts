import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import type { SessionInput, Stats } from "@eye/shared";
import { thin } from "../services/sessions.ts";
import { Browser, createInvite, json, makeApp, resetDb } from "../../test/helpers.ts";

const DAY = 86_400_000;

/** 设备上的日历日：和浏览器一样按本地时区算 */
const localDateOf = (at = Date.now()): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** 一条说得通的记录：一分钟前结束，日期和结束时间一致 */
function input(over: Partial<SessionInput> = {}): SessionInput {
  const endedAt = Date.now() - 60_000;
  return {
    id: randomUUID(),
    gameId: "hold-converge",
    endedAt,
    localDate: localDateOf(endedAt),
    seconds: 180,
    score: 95,
    metrics: { peak: 12.5, holdSeconds: 30, checks: 4 },
    options: { load: 0 },
    early: false,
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

/** 注册一个账号。注册时选外隐斜，自带的计划就是四个步骤的「外隐斜日常流程」，下面按它的步骤号对计划的归属 */
async function signUp(email = "a@example.com"): Promise<Browser> {
  const b = new Browser(app());
  expect((await b.post("/api/auth/register", { email, password: "pupil-train-88", inviteCode: await createInvite(ctx!.db), phoria: "exo" })).status).toBe(201);
  return b;
}

const upload = (b: Browser, sessions: SessionInput[], imported?: boolean) =>
  b.post("/api/sessions", imported ? { sessions, imported } : { sessions });

/** 新账号自带的默认计划：轨迹追踪、集合保持、拉近推远、挑出近球 */
async function defaultPlan(b: Browser): Promise<{ id: string }> {
  return (await json(await b.get(`/api/plans/current?today=${localDateOf()}`))).plan as { id: string };
}

describe("上报训练记录", () => {
  test("上报后能查到；断网重传同一条不会存成两条", async () => {
    const b = await signUp();
    const first = await upload(b, [input(), input()]);
    expect(first.status).toBe(200);
    expect(await json(first)).toEqual({ saved: 2 });
    expect(await json(await upload(b, [input()]))).toEqual({ saved: 1 });

    // 重传第一批里的第一条：已经是 3 条，再传仍然是 3 条
    const retry = input();
    expect(await json(await upload(b, [retry]))).toEqual({ saved: 1 });
    expect(await json(await upload(b, [retry]))).toEqual({ saved: 0 });
    const list = await json(await b.get("/api/sessions"));
    expect(list.sessions).toHaveLength(4);
  });

  test("时间说不通的记录被拒绝，并指出是第几条", async () => {
    const b = await signUp();
    const future = await upload(b, [input(), input({ endedAt: Date.now() + DAY, localDate: localDateOf(Date.now() + DAY) })]);
    expect(future.status).toBe(400);
    expect((await json(future)).error).toMatchObject({ fields: { sessions: "第 2 条：结束时间在未来" } });

    const mismatch = await upload(b, [input({ localDate: "2020-01-01" })]);
    expect(mismatch.status).toBe(400);
    expect((await json(mismatch)).error).toMatchObject({ fields: { sessions: "第 1 条：日期和结束时间对不上" } });

    const impossible = await upload(b, [input({ localDate: "2026-02-30" })]);
    expect(impossible.status).toBe(400);
    expect((await json(impossible)).error).toMatchObject({ fields: { sessions: "第 1 条：日期不存在" } });
  });

  test("格式不对的记录被拒绝", async () => {
    const b = await signUp();
    const bad = await upload(b, [input({ id: "not-a-uuid" as unknown as SessionInput["id"] }), input({ gameId: "Bad Game" })]);
    expect(bad.status).toBe(400);
    expect((await json(bad)).error).toMatchObject({
      fields: { "sessions.0.id": "记录 ID 格式不对", "sessions.1.gameId": "游戏 ID 格式不对" },
    });

    const tooMany = await upload(b, Array.from({ length: 201 }, () => input()));
    expect(tooMany.status).toBe(400);
    expect(await json(await b.get("/api/sessions"))).toMatchObject({ sessions: [] });
  });

  test("没登录不能上报", async () => {
    expect((await upload(new Browser(app()), [input()])).status).toBe(401);
  });

  test("从浏览器本地导入的记录带导入标记", async () => {
    const b = await signUp();
    expect((await upload(b, [input()], true)).status).toBe(200);
    expect(await json(await b.get("/api/sessions"))).toMatchObject({ sessions: [{ imported: true }] });
  });
});

describe("查看训练记录", () => {
  test("按结束时间从新到旧排列，显示的指标和上报的一致", async () => {
    const b = await signUp();
    const plan = await defaultPlan(b);
    await upload(b, [input({ endedAt: Date.now() - 2 * 60_000 }), input({ early: true, planId: plan.id, planStep: 1 })]);
    const list = await json(await b.get("/api/sessions"));
    expect(list.sessions).toHaveLength(2);
    const [newer, older] = list.sessions as Array<Record<string, unknown>>;
    expect(newer.early).toBe(true);
    // 默认计划的第 2 步是集合保持，和记录的游戏对得上，所以保留了计划的归属
    expect(newer.planId).toBe(plan.id);
    expect(newer.planStep).toBe(1);
    expect(newer.metrics).toEqual({ peak: 12.5, holdSeconds: 30, checks: 4 });
    expect(newer.options).toEqual({ load: 0 });
    expect(older.early).toBe(false);
    expect(older.planId).toBeNull();
    expect(String(newer.endedAt) > String(older.endedAt)).toBe(true);
    expect(list.next).toBeNull();
  });

  test("计划归属对不上的记录当作自由练习：不是自己的计划、步骤号或游戏对不上", async () => {
    const b = await signUp();
    const plan = await defaultPlan(b);
    await upload(b, [
      input({ planId: randomUUID(), planStep: 0 }),
      input({ planId: plan.id, planStep: 9 }),
      input({ planId: plan.id, planStep: 0, gameId: "near-balls" }),
      input({ planId: plan.id, planStep: 3, gameId: "near-balls" }),
    ]);
    const list = (await json(await b.get("/api/sessions"))).sessions as Array<Record<string, unknown>>;
    // 四场几乎同一毫秒结束，顺序不确定，所以只看有没有带计划的
    const linked = list.filter((s) => s.planStep !== null);
    expect(linked).toHaveLength(1);
    expect(linked[0]).toMatchObject({ planStep: 3, planId: plan.id, gameId: "near-balls" });
    expect(await json(await b.get("/api/sessions?kind=plan"))).toMatchObject({ sessions: [{ planStep: 3 }] });
  });

  test("分页：每一页接着上一页，不重不漏", async () => {
    const b = await signUp();
    await upload(
      b,
      Array.from({ length: 7 }, (_, i) => input({ endedAt: Date.now() - (i + 1) * 60_000, score: i })),
    );
    const seen: number[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page++) {
      const res = await json(await b.get(`/api/sessions?limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`));
      seen.push(...(res.sessions as Array<{ score: number }>).map((s) => s.score));
      cursor = res.next as string | null;
      if (!cursor) break;
    }
    // 分数 i 的记录结束于 i+1 分钟前，所以从新到旧是 0,1,2…6
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  test("翻页位置不对时返回 400", async () => {
    const b = await signUp();
    expect((await b.get("/api/sessions?cursor=nonsense")).status).toBe(400);
  });

  test("可以按游戏和计划内 / 自由练习筛选", async () => {
    const b = await signUp();
    const plan = await defaultPlan(b);
    const now = Date.now();
    await upload(b, [
      input({ gameId: "near-balls", endedAt: now - 3 * 60_000, metrics: { threshold: 400 }, planId: plan.id, planStep: 3 }),
      input({ gameId: "near-balls", endedAt: now - 2 * 60_000, metrics: { threshold: 300 } }),
      input({ gameId: "trace-lines", endedAt: now - 60_000, metrics: { correct: 9 } }),
    ]);
    expect(await json(await b.get("/api/sessions?game=near-balls"))).toMatchObject({ sessions: [{ metrics: { threshold: 300 } }, { metrics: { threshold: 400 } }] });
    expect(await json(await b.get("/api/sessions?kind=free"))).toMatchObject({ sessions: [{ gameId: "trace-lines" }, { gameId: "near-balls" }] });
    expect(await json(await b.get("/api/sessions?kind=plan"))).toMatchObject({ sessions: [{ gameId: "near-balls", planId: plan.id }] });
    expect(await json(await b.get("/api/sessions?game=near-balls&kind=plan"))).toMatchObject({ sessions: [{ planId: plan.id }] });
  });

  test("只能看到自己的记录", async () => {
    const a = await signUp("a@example.com");
    const b = await signUp("b@example.com");
    await upload(a, [input()]);
    expect(await json(await b.get("/api/sessions"))).toMatchObject({ sessions: [] });
    expect(await json(await b.get("/api/stats"))).toMatchObject({ count: 0, days: [] });
  });
});

describe("统计", () => {
  test("次数、天数、每个日历日的场次，以及每个游戏的最近一场和指标极值", async () => {
    const b = await signUp();
    const now = Date.now();
    const threeDaysAgo = now - 3 * DAY;
    await upload(b, [
      input({ gameId: "hold-converge", endedAt: threeDaysAgo, localDate: localDateOf(threeDaysAgo), metrics: { peak: 8 }, seconds: 60 }),
      input({ gameId: "hold-converge", endedAt: now - 2 * 60_000, metrics: { peak: 14 }, seconds: 120 }),
      input({ gameId: "near-balls", endedAt: now - 60_000, metrics: { threshold: 0 }, seconds: 60 }),
      input({ gameId: "near-balls", endedAt: now - 30_000, metrics: { threshold: 200 }, seconds: 30 }),
      input({ gameId: "trace-lines", endedAt: now - 20_000, metrics: { correct: 7, wrong: 2 }, seconds: 90 }),
    ]);
    const stats = (await json(await b.get("/api/stats"))) as unknown as Stats;
    expect(stats.count).toBe(5);
    expect(stats.seconds).toBe(360);
    expect(stats.days).toEqual([localDateOf(threeDaysAgo), localDateOf(now)].sort());

    const today = localDateOf(now);
    expect(stats.perDay[today]).toEqual({ count: 4, seconds: 300 });
    expect(stats.perDay[localDateOf(threeDaysAgo)]).toEqual({ count: 1, seconds: 60 });

    // 最近一场：同一游戏取结束时间最晚的那场
    expect(stats.byGame["hold-converge"].last?.metrics).toEqual({ peak: 14 });
    expect(stats.byGame["hold-converge"].best.peak).toEqual({ max: 14, min: 8 });
    // 最小值不算 0
    expect(stats.byGame["near-balls"].best.threshold).toEqual({ max: 200, min: 200 });
    expect(stats.byGame["near-balls"].last?.metrics).toEqual({ threshold: 200 });
    expect(stats.byGame["trace-lines"].best).toEqual({ correct: { max: 7, min: 7 }, wrong: { max: 2, min: 2 } });
  });

  test("全是 0 的指标没有最小值", async () => {
    const b = await signUp();
    await upload(b, [input({ gameId: "hidden-e", metrics: { threshold: 0 } })]);
    const stats = (await json(await b.get("/api/stats"))) as unknown as Stats;
    expect(stats.byGame["hidden-e"].best.threshold).toEqual({ max: 0, min: null });
  });
});

describe("走势", () => {
  test("按时间升序给出某个游戏某个指标的点", async () => {
    const b = await signUp();
    const now = Date.now();
    await upload(b, [
      input({ gameId: "hold-diverge", endedAt: now - 3 * 60_000, metrics: { peak: 6 } }),
      input({ gameId: "hold-diverge", endedAt: now - 60_000, metrics: { peak: 9 } }),
      input({ gameId: "hold-converge", endedAt: now - 60_000, metrics: { peak: 99 } }),
    ]);
    const series = await json(await b.get("/api/sessions/series?game=hold-diverge&metric=peak"));
    expect(series).toEqual([
      { at: expect.any(Number), value: 6 },
      { at: expect.any(Number), value: 9 },
    ]);
    expect(await json(await b.get("/api/sessions/series?game=none&metric=peak"))).toEqual([]);
  });

  test("点太多时等间隔抽稀，保留第一个和最后一个", () => {
    expect(thin([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(thin([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4)).toEqual([1, 4, 7, 10]);
    expect(thin([1, 2], 1)).toEqual([1, 2]);
  });
});

describe("导出", () => {
  test("导出包含账号、眼镜设置和全部记录", async () => {
    const b = await signUp("export@example.com");
    await b.patch("/api/settings", { redEye: "right" });
    // 两场结束时间错开，导出的顺序才是确定的（从早到晚）
    await upload(b, [input({ gameId: "near-balls", endedAt: Date.now() - 120_000 }), input({ endedAt: Date.now() - 60_000 })]);
    const res = await b.get("/api/export");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(await res.json()).toMatchObject({
      format: "eye-exercise-export",
      version: 1,
      user: { email: "export@example.com" },
      settings: { redEye: "right", filter: "red-cyan" },
      sessions: [{ gameId: "near-balls" }, { gameId: "hold-converge" }],
      // 自带的默认计划也在导出里：四个步骤、一个版本、还没有完成记录
      plans: [
        {
          seq: 1,
          name: "外隐斜日常流程",
          status: "active",
          steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge" }, { gameId: "vergence-range" }, { gameId: "near-balls" }],
          days: [],
          revisions: [{ perDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] }],
        },
      ],
    });
  });
});

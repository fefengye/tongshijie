import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { count } from "drizzle-orm";
import { authSessions, users } from "../db/schema.ts";
import { resetPassword } from "../services/account.ts";
import { Browser, ageSessions, createInvite, expireSessions, json, makeApp, resetDb } from "../../test/helpers.ts";

const PASS = "pupil-train-88";
const EMAIL = "a@example.com";

let ctx: Awaited<ReturnType<typeof makeApp>> | null = null;

beforeEach(async () => {
  await ctx?.pool.end();
  ctx = await makeApp();
  await resetDb(ctx.db);
});

afterAll(async () => {
  await ctx?.pool.end();
});

const db = () => ctx!.db;
const app = () => ctx!.app;

async function register(body: { email: string; password: string; inviteCode?: string; phoria?: "exo" | "eso" }): Promise<{ b: Browser; res: Response }> {
  const b = new Browser(app());
  return { b, res: await b.post("/api/auth/register", body) };
}

/** 注册一个账号并断言成功，返回已登录的浏览器 */
async function signUp(email = EMAIL, password = PASS): Promise<Browser> {
  const { b, res } = await register({ email, password, inviteCode: await createInvite(db()) });
  expect(res.status).toBe(201);
  return b;
}

/** 在另一个浏览器上登录同一个账号 */
async function loginElsewhere(email = EMAIL, password = PASS): Promise<Browser> {
  const b = new Browser(app());
  expect((await b.post("/api/auth/login", { email, password })).status).toBe(200);
  return b;
}

describe("注册与登录", () => {
  test("凭邀请码注册后即为登录状态，带着默认的眼镜设置", async () => {
    const b = await signUp("  A@Example.COM ");
    const res = await b.get("/api/me");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      user: { id: expect.any(String), email: EMAIL, nickname: null, nonDominantEye: null, phoria: null, createdAt: expect.any(String) },
      settings: { redEye: "left", filter: "red-cyan", level: { left: 1, right: 1 } },
    });
  });

  test("登录 Cookie 不给页面脚本读、只随同站请求发送、带有效期", async () => {
    const { res } = await register({ email: EMAIL, password: PASS, inviteCode: await createInvite(db()) });
    const cookie = res.headers.getSetCookie().join("\n");
    expect(cookie).toMatch(/eye_session=[\w-]+/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toMatch(/Expires=[A-Z][a-z]{2}, \d/);
  });

  test("退出后登录态失效", async () => {
    const b = await signUp();
    expect((await b.post("/api/auth/logout")).status).toBe(204);
    expect((await b.get("/api/me")).status).toBe(401);
  });

  test("登录时邮箱的大小写和首尾空格不影响结果", async () => {
    await signUp();
    const b = await loginElsewhere("  A@Example.com ");
    expect((await b.get("/api/me")).status).toBe(200);
  });

  test("密码不对和账号不存在返回同样的 401", async () => {
    await signUp();
    for (const email of [EMAIL, "nobody@example.com"]) {
      const res = await new Browser(app()).post("/api/auth/login", { email, password: "wrong-password" });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: { code: "bad_credentials", message: "邮箱或密码不对" } });
    }
  });

  test("邀请码缺失、无效或已用过时不能注册", async () => {
    const b = new Browser(app());
    const missing = await b.post("/api/auth/register", { email: "x@example.com", password: PASS });
    expect(missing.status).toBe(400);
    expect((await json(missing)).error).toMatchObject({ fields: { inviteCode: "请输入邀请码" } });

    const invalid = await b.post("/api/auth/register", { email: "x@example.com", password: PASS, inviteCode: "ZZZZZ-ZZZZZ" });
    expect(invalid.status).toBe(400);

    const code = await createInvite(db());
    expect((await new Browser(app()).post("/api/auth/register", { email: "x@example.com", password: PASS, inviteCode: code })).status).toBe(201);
    const second = await new Browser(app()).post("/api/auth/register", { email: "y@example.com", password: PASS, inviteCode: code });
    expect(second.status).toBe(400);
    const [row] = await db().select({ n: count() }).from(users);
    expect(row.n).toBe(1);
  });

  test("同一个邮箱不能注册两次", async () => {
    await signUp();
    const res = await new Browser(app()).post("/api/auth/register", { email: EMAIL.toUpperCase(), password: PASS, inviteCode: await createInvite(db()) });
    expect(res.status).toBe(409);
    expect((await json(res)).error).toMatchObject({ code: "email_taken" });
  });

  test("邮箱格式或密码太短时返回 400，并指出是哪个字段", async () => {
    const b = new Browser(app());
    const badEmail = await b.post("/api/auth/register", { email: "not-an-email", password: PASS, inviteCode: "ABCDE-FGHJK" });
    expect(badEmail.status).toBe(400);
    expect((await json(badEmail)).error).toMatchObject({ fields: { email: "请输入有效的邮箱" } });

    const short = await b.post("/api/auth/register", { email: "x@example.com", password: "123", inviteCode: "ABCDE-FGHJK" });
    expect(short.status).toBe(400);
    expect((await json(short)).error).toMatchObject({ fields: { password: "至少 8 位" } });
  });

  test("邀请码制下 options 接口告诉前端需要邀请码", async () => {
    expect(await (await new Browser(app()).get("/api/auth/options")).json()).toEqual({ registration: "invite" });
  });

  test("开放注册模式下不需要邀请码", async () => {
    const open = await makeApp({ registration: "open" });
    try {
      const b = new Browser(open.app);
      expect((await b.post("/api/auth/register", { email: EMAIL, password: PASS })).status).toBe(201);
      expect(await (await b.get("/api/auth/options")).json()).toEqual({ registration: "open" });
    } finally {
      await open.pool.end();
    }
  });
});

describe("登录态", () => {
  test("过期后失效", async () => {
    const b = await signUp();
    await expireSessions(db());
    expect((await b.get("/api/me")).status).toBe(401);
  });

  test("满一天没续期就自动续期，并通过 Cookie 延长有效期", async () => {
    const b = await signUp();
    await ageSessions(db());
    const res = await b.get("/api/me");
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => c.startsWith("eye_session="))).toBe(true);
    const [row] = await db().select().from(authSessions);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  test("刚续过期的请求不重复续期", async () => {
    const b = await signUp();
    const res = await b.get("/api/me");
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  test("退出其他设备只踢掉别的登录态，当前设备保持登录", async () => {
    const b1 = await signUp();
    const b2 = await loginElsewhere();
    const b3 = await loginElsewhere();
    expect(await json(await b1.post("/api/auth/revoke-others"))).toEqual({ revoked: 2 });
    expect((await b2.get("/api/me")).status).toBe(401);
    expect((await b3.get("/api/me")).status).toBe(401);
    expect((await b1.get("/api/me")).status).toBe(200);
  });

  test("踢掉其它设备不会影响别的账号", async () => {
    const b1 = await signUp("one@example.com");
    const b2 = await signUp("two@example.com");
    await b1.post("/api/auth/revoke-others");
    expect((await b2.get("/api/me")).status).toBe(200);
  });
});

describe("改密码", () => {
  test("当前密码不对时拒绝，密码保持不变", async () => {
    const b = await signUp();
    const res = await b.post("/api/auth/change-password", { currentPassword: "wrong-password", newPassword: "newpass123" });
    expect(res.status).toBe(400);
    expect((await json(res)).error).toMatchObject({ fields: { currentPassword: "当前密码不对" } });
    await loginElsewhere();
  });

  test("改对后旧密码失效、其它设备下线、当前设备保持登录", async () => {
    const b1 = await signUp();
    const b2 = await loginElsewhere();
    expect((await b1.post("/api/auth/change-password", { currentPassword: PASS, newPassword: "newpass123" })).status).toBe(204);
    expect((await b2.get("/api/me")).status).toBe(401);
    expect((await b1.get("/api/me")).status).toBe(200);
    const wrong = await new Browser(app()).post("/api/auth/login", { email: EMAIL, password: PASS });
    expect(wrong.status).toBe(401);
    await loginElsewhere(EMAIL, "newpass123");
  });

  test("新密码和现在一样时拒绝", async () => {
    const b = await signUp();
    const res = await b.post("/api/auth/change-password", { currentPassword: PASS, newPassword: PASS });
    expect(res.status).toBe(400);
    expect((await json(res)).error).toMatchObject({ fields: { newPassword: "新密码不能和现在的密码一样" } });
  });

  test("管理员重置密码后所有设备下线", async () => {
    const b = await signUp();
    expect(await resetPassword(db(), ` ${EMAIL.toUpperCase()} `, "reset-pass-9")).not.toBeNull();
    expect(await resetPassword(db(), "nobody@example.com", "x")).toBeNull();
    expect((await b.get("/api/me")).status).toBe(401);
    await loginElsewhere(EMAIL, "reset-pass-9");
  });
});

describe("资料与眼镜设置", () => {
  test("可以修改昵称和非主视眼", async () => {
    const b = await signUp();
    const res = await b.patch("/api/me", { nickname: " 小明 ", nonDominantEye: "right" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ user: { nickname: "小明", nonDominantEye: "right" } });
    expect(await (await b.patch("/api/me", { nickname: null })).json()).toMatchObject({ user: { nickname: null, nonDominantEye: "right" } });
  });

    test("只传了哪项就只改哪项", async () => {
      const b = await signUp();
      await b.patch("/api/me", { nickname: "小明", phoria: "eso" });
      expect(await (await b.patch("/api/me", { nonDominantEye: "left" })).json()).toMatchObject({ user: { nickname: "小明", nonDominantEye: "left", phoria: "eso" } });
    });

    test("注册时可以选隐斜类型，以后能改也能改回「还没确定」", async () => {
      const { b } = await register({ email: EMAIL, password: PASS, inviteCode: await createInvite(db()), phoria: "eso" });
      expect(await (await b.get("/api/me")).json()).toMatchObject({ user: { phoria: "eso" } });
      expect(await (await b.patch("/api/me", { phoria: "exo" })).json()).toMatchObject({ user: { phoria: "exo" } });
      expect(await (await b.patch("/api/me", { phoria: null })).json()).toMatchObject({ user: { phoria: null } });
      const bad = await b.patch("/api/me", { phoria: "straight" });
      expect(bad.status).toBe(400);
      expect((await json(bad)).error).toMatchObject({ fields: { phoria: expect.any(String) } });
    });

  test("眼镜设置可以修改并同步", async () => {
    const b = await signUp();
    const res = await b.patch("/api/settings", { redEye: "right", filter: "red-green", level: { left: 0.5, right: 0.8 } });
    expect(await res.json()).toMatchObject({ settings: { redEye: "right", filter: "red-green", level: { left: 0.5, right: 0.8 } } });
    expect(await (await b.get("/api/me")).json()).toMatchObject({ settings: { redEye: "right", filter: "red-green" } });
  });

  test("亮度超出范围时返回 400，并指出是哪只眼", async () => {
    const b = await signUp();
    const res = await b.patch("/api/settings", { level: { left: 2, right: 0.8 } });
    expect(res.status).toBe(400);
    expect((await json(res)).error).toMatchObject({ fields: { "level.left": "亮度最高 100%" } });
  });

  test("昵称太长时返回 400", async () => {
    const b = await signUp();
    const res = await b.patch("/api/me", { nickname: "一".repeat(21) });
    expect(res.status).toBe(400);
    expect((await json(res)).error).toMatchObject({ fields: { nickname: "最多 20 个字" } });
  });
});

describe("防护", () => {
  test("没登录不能访问需要登录的接口", async () => {
    const b = new Browser(app());
    expect((await b.get("/api/me")).status).toBe(401);
    expect((await b.post("/api/auth/logout")).status).toBe(401);
    expect((await b.patch("/api/me", { nickname: "x" })).status).toBe(401);
  });

  test("不带防跨站请求头的提交被拒绝", async () => {
    const body = JSON.stringify({ email: EMAIL, password: PASS });
    // 带了请求头才进入正常处理（这里因为没有账号所以是 401）
    const withHeader = await app().request("/api/auth/login", { method: "POST", headers: { "x-eye-request": "1", "content-type": "application/json" }, body });
    expect(withHeader.status).toBe(401);
    const noHeader = await app().request("/api/auth/login", { method: "POST", body });
    expect(noHeader.status).toBe(403);
    const crossSite = await new Browser(app()).postCrossSite("/api/auth/login", { email: EMAIL, password: PASS });
    expect(crossSite.status).toBe(403);
  });

  test("接口响应带基本的安全响应头", async () => {
    const res = await new Browser(app()).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });

  test("GET 请求不需要防跨站请求头", async () => {
    expect((await app().request("/api/health")).status).toBe(200);
  });
});

describe("限速", () => {
  test("同一个邮箱连续输错 10 次后返回 429，连正确密码也暂时不放行", async () => {
    await signUp();
    const b = new Browser(app());
    for (let i = 0; i < 10; i++) expect((await b.post("/api/auth/login", { email: EMAIL, password: "wrong-password" })).status).toBe(401);
    const blocked = await b.post("/api/auth/login", { email: EMAIL, password: PASS });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
    expect((await json(blocked)).error).toMatchObject({ code: "rate_limited" });
  });

  test("登录成功后这个邮箱的计数清零", async () => {
    await signUp();
    const b = new Browser(app());
    for (let i = 0; i < 9; i++) await b.post("/api/auth/login", { email: EMAIL, password: "wrong-password" });
    expect((await b.post("/api/auth/login", { email: EMAIL, password: PASS })).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await b.post("/api/auth/login", { email: EMAIL, password: "wrong-password" })).status).toBe(401);
  });

  test("别的邮箱不受影响", async () => {
    await signUp();
    const b = new Browser(app());
    for (let i = 0; i < 10; i++) await b.post("/api/auth/login", { email: EMAIL, password: "wrong-password" });
    expect((await b.post("/api/auth/login", { email: "nobody@example.com", password: "x" })).status).toBe(401);
  });
});

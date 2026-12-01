import { sql } from "drizzle-orm";
import { createApp, type AppType } from "../src/app.ts";
import { createDb, type Db } from "../src/db/client.ts";
import { loadConfig, type Config, type RegistrationMode } from "../src/env.ts";
import { RateLimiter } from "../src/http/rateLimit.ts";
import { createInvite } from "../src/services/invites.ts";
import { testDbUrl } from "./setup.ts";

export { createInvite };

/** 每个测试文件建一个独立的应用：自己的连接池、自己的限速器 */
export async function makeApp(opts: { registration?: RegistrationMode } = {}) {
  const url = testDbUrl();
  const config: Config = {
    ...loadConfig(),
    env: "test",
    databaseUrl: url,
    testDatabaseUrl: url,
    registrationMode: opts.registration ?? "invite",
  };
  const { db, pool } = createDb(url);
  return { app: createApp({ db, config, limiter: new RateLimiter() }), db, config, pool };
}

/** 清空所有表。只会作用于名字以 _test 结尾的库（testDbUrl 里检查过） */
export async function resetDb(db: Db): Promise<void> {
  await db.execute(
    sql.raw("TRUNCATE auth_sessions, invite_uses, invite_codes, training_sessions, plan_days, plan_revisions, plans, user_settings, users CASCADE"),
  );
}

/** 改状态的请求必须带的请求头，相当于浏览器里的同源请求 */
const BASE_HEADERS = { "x-eye-request": "1", origin: "http://localhost" };
const JSON_HEADERS = { ...BASE_HEADERS, "content-type": "application/json" };

/** 模拟一个浏览器：记住 Cookie，带上防跨站的请求头 */
export class Browser {
  private cookies = new Map<string, string>();
  private app: AppType;

  constructor(app: AppType) {
    this.app = app;
  }

  get(path: string): Promise<Response> {
    return Promise.resolve(this.app.request(path, { headers: this.headers(BASE_HEADERS) }));
  }

  post(path: string, body?: unknown): Promise<Response> {
    return this.send("POST", path, body);
  }

  patch(path: string, body: unknown): Promise<Response> {
    return this.send("PATCH", path, body);
  }

  /** 发请求但不带防跨站的请求头，模拟别的网站伪造的提交 */
  postCrossSite(path: string, body: unknown): Promise<Response> {
    return Promise.resolve(
      this.app.request(path, {
        method: "POST",
        headers: { cookie: this.cookieHeader(), "sec-fetch-site": "cross-site", "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }

  private async send(method: string, path: string, body: unknown): Promise<Response> {
    const res = await this.app.request(path, { method, headers: this.headers(JSON_HEADERS), body: JSON.stringify(body) });
    for (const cookie of res.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return res;
  }

  private cookieHeader(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  private headers(base: Record<string, string>): Record<string, string> {
    const cookie = this.cookieHeader();
    return cookie ? { ...base, cookie } : { ...base };
  }
}

export async function json(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

/** 把某人的全部登录态改成"已经过期" */
export async function expireSessions(db: Db): Promise<void> {
  await db.execute(sql`UPDATE auth_sessions SET expires_at = now() - interval '1 day'`);
}

/** 把某人的全部登录态改成"上次访问是两天前" */
export async function ageSessions(db: Db): Promise<void> {
  await db.execute(sql`UPDATE auth_sessions SET last_seen_at = now() - interval '2 days', expires_at = now() + interval '1 day'`);
}

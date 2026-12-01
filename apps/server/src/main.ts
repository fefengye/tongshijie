import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import path from "node:path";
import { createApp } from "./app.ts";
import { createDb, explainDatabaseError } from "./db/client.ts";
import { runMigrations } from "./db/migrate.ts";
import { REPO_ROOT, loadConfig } from "./env.ts";
import { RateLimiter } from "./http/rateLimit.ts";

/** 生产模式下给页面加的内容安全策略。页面没有内联脚本，样式用到了行内 style 属性 */
const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** SERVE_WEB 打开时（pnpm start）由这个进程托管 apps/web/dist，也就是 Vite 构建好的页面 */
function serveWeb(app: ReturnType<typeof createApp>): void {
  const dist = path.join(REPO_ROOT, "apps/web/dist");
  if (!existsSync(path.join(dist, "index.html"))) {
    console.warn(`没有找到 ${dist}：请先 pnpm build。这次只提供接口。`);
    return;
  }
  const root = path.relative(process.cwd(), dist).replace(/\\/g, "/") || ".";
  app.use("*", async (c, next) => {
    await next();
    c.header("Content-Security-Policy", CSP);
  });
  app.get("*", serveStatic({ root }));
  // 页面用的是哈希路由，任何路径都回到同一个 index.html
  app.get("*", serveStatic({ path: `${root}/index.html` }));
}

async function main(): Promise<void> {
  const config = loadConfig();
  await runMigrations(config.databaseUrl);
  const { db, pool } = createDb(config.databaseUrl);
  const app = createApp({ db, config, limiter: new RateLimiter() });
  if (config.serveWeb) serveWeb(app);

  serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
    const shown = config.host === "0.0.0.0" || config.host === "::" ? "localhost" : config.host;
    console.log(`眼睛练习服务已启动：http://${shown}:${info.port}（注册方式：${config.registrationMode}${config.serveWeb ? "，同时托管页面" : ""}）`);
  });

  const shutdown = () => void pool.end().finally(() => process.exit(0));
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err: unknown) => {
  const hint = explainDatabaseError(err);
  if (hint) console.error(`启动失败：${hint}\n`);
  console.error(err);
  process.exit(1);
});

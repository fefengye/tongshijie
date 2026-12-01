import { Hono } from "hono";
import { errorBody, onError } from "./http/errors.ts";
import { baseHeaders, csrf, type AppEnv, type Deps } from "./http/guard.ts";
import { authRoutes } from "./routes/auth.ts";
import { meRoutes } from "./routes/me.ts";
import { planRoutes } from "./routes/plans.ts";
import { sessionsRoutes } from "./routes/sessions.ts";

/**
 * 整个 /api。
 * 必须用链式写法把路由类型累积下来，AppType 才带着每个接口的入参和返回值。
 * 生产模式下页面文件由 main.ts 挂在它后面。
 */
export function createApp(deps: Deps) {
  return new Hono<AppEnv>()
    .use("/api/*", baseHeaders)
    .use("/api/*", csrf)
    // 不需要登录的接口要放在 /api 那组（带登录检查）之前
    .get("/api/health", (c) => c.json({ ok: true }))
    .route("/api/auth", authRoutes(deps))
    // 带具体路径的接口要排在 /api 那组之前：那组对没匹配上的路径会直接回 404
    .route("/api", sessionsRoutes(deps))
    .route("/api", planRoutes(deps))
    .route("/api", meRoutes(deps))
    .notFound((c) => c.json(errorBody("not_found", "没有这个接口"), 404))
    .onError(onError);
}

/** 前端用它推断每个接口的入参和返回值 */
export type AppType = ReturnType<typeof createApp>;

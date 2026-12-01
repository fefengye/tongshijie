import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { sessionBatchSchema, sessionQuerySchema, seriesQuerySchema } from "@eye/shared";
import { auth, requireAuth, type AppEnv, type Deps } from "../http/guard.ts";
import { invalidHook } from "../http/validate.ts";
import { checkSessions, exportAll, listSessions, saveSessions, seriesFor, statsFor } from "../services/sessions.ts";

/** 训练记录相关的接口，都要先登录。链式写法是为了把路由类型累积给前端 */
export function sessionsRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .use("*", requireAuth(deps))
    .post(
      "/sessions",
      zValidator("json", sessionBatchSchema, invalidHook),
      async (c) => {
        const batch = c.req.valid("json");
        checkSessions(batch.sessions);
        return c.json({ saved: await saveSessions(deps.db, auth(c).user.id, batch) });
      },
    )
    .get(
      "/sessions",
      zValidator("query", sessionQuerySchema, invalidHook),
      async (c) => c.json(await listSessions(deps.db, auth(c).user.id, c.req.valid("query"))),
    )
    .get(
      "/sessions/series",
      zValidator("query", seriesQuerySchema, invalidHook),
      async (c) => {
        const q = c.req.valid("query");
        return c.json(await seriesFor(deps.db, auth(c).user.id, q.game, q.metric));
      },
    )
    .get("/stats", async (c) => c.json(await statsFor(deps.db, auth(c).user.id)))
    .get("/export", async (c) => {
      const a = auth(c);
      c.header("Content-Disposition", `attachment; filename="eye-exercise-export.json"`);
      return c.json(await exportAll(deps.db, a.user, a.settings));
    });
}

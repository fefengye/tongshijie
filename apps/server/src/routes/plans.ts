import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { calendarQuerySchema, planDateBodySchema, planInputSchema, planPatchWithDateSchema, todayQuerySchema } from "@eye/shared";
import { auth, requireAuth, type AppEnv, type Deps } from "../http/guard.ts";
import { invalidHook } from "../http/validate.ts";
import {
  calendarFor,
  checkToday,
  createPlan,
  currentPlan,
  endPlan,
  pausePlan,
  planHistory,
  resumePlan,
  updatePlan,
} from "../services/plans.ts";

/** 训练计划的接口，都要先登录。链式写法是为了把路由类型累积给前端 */
export function planRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .use("*", requireAuth(deps))
    .get(
      "/plans/current",
      zValidator("query", todayQuerySchema, invalidHook),
      async (c) => c.json(await currentPlan(deps.db, auth(c).user.id, checkToday(c.req.valid("query").today))),
    )
    .get("/plans/history", async (c) => c.json(await planHistory(deps.db, auth(c).user.id)))
    // "今天"放在查询参数里，和"当前计划"的接口一致
    .post(
      "/plans",
      zValidator("json", planInputSchema, invalidHook),
      zValidator("query", todayQuerySchema, invalidHook),
      async (c) => c.json(await createPlan(deps.db, auth(c).user.id, c.req.valid("json"), checkToday(c.req.valid("query").today)), 201),
    )
    .get(
      "/plans/:id/calendar",
      zValidator("query", calendarQuerySchema, invalidHook),
      async (c) => {
        const q = c.req.valid("query");
        return c.json(await calendarFor(deps.db, auth(c).user.id, c.req.param("id"), q.month, checkToday(q.today)));
      },
    )
    .patch(
      "/plans/:id",
      zValidator("json", planPatchWithDateSchema, invalidHook),
      async (c) => {
        const { today, ...patch } = c.req.valid("json");
        return c.json(await updatePlan(deps.db, auth(c).user.id, c.req.param("id"), patch, checkToday(today)));
      },
    )
    .post(
      "/plans/:id/pause",
      zValidator("json", planDateBodySchema, invalidHook),
      async (c) => c.json(await pausePlan(deps.db, auth(c).user.id, c.req.param("id"), checkToday(c.req.valid("json").today))),
    )
    .post(
      "/plans/:id/resume",
      zValidator("json", planDateBodySchema, invalidHook),
      async (c) => c.json(await resumePlan(deps.db, auth(c).user.id, c.req.param("id"), checkToday(c.req.valid("json").today))),
    )
    .post(
      "/plans/:id/end",
      zValidator("json", planDateBodySchema, invalidHook),
      async (c) => c.json(await endPlan(deps.db, auth(c).user.id, c.req.param("id"), checkToday(c.req.valid("json").today))),
    );
}

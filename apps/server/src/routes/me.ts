import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { glassesPatchSchema, profilePatchSchema } from "@eye/shared";
import { errorBody } from "../http/errors.ts";
import { auth, requireAuth, type AppEnv, type Deps } from "../http/guard.ts";
import { invalidHook } from "../http/validate.ts";
import { toGlasses, toProfile, updateGlasses, updateProfile } from "../services/account.ts";

/**
 * 当前登录的人：账号资料和同步的眼镜设置。都要先登录。
 * 必须用链式写法把路由类型累积下来，前端靠它推断接口类型。
 */
export function meRoutes(deps: Deps) {
  return new Hono<AppEnv>()
    .use("*", requireAuth(deps))
    .get("/me", (c) => {
      const a = auth(c);
      return c.json({ user: toProfile(a.user), settings: toGlasses(a.settings) });
    })
    .patch("/me", zValidator("json", profilePatchSchema, invalidHook), async (c) =>
      c.json({ user: toProfile(await updateProfile(deps.db, auth(c).user.id, c.req.valid("json"))) }),
    )
    .patch("/settings", zValidator("json", glassesPatchSchema, invalidHook), async (c) =>
      c.json({ settings: toGlasses(await updateGlasses(deps.db, auth(c).user.id, c.req.valid("json"))) }),
    )
    .notFound((c) => c.json(errorBody("not_found", "没有这个接口"), 404));
}

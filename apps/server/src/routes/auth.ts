import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { changePasswordSchema, loginSchema, registerSchema, type GlassesSettings, type UserProfile } from "@eye/shared";
import { clearSessionCookie, createSession, deleteOtherSessions, deleteSession, setSessionCookie } from "../auth/session.ts";
import { userSettings, type User } from "../db/schema.ts";
import { fail } from "../http/errors.ts";
import { auth, clientIp, requireAuth, type AppEnv, type Deps } from "../http/guard.ts";
import { LOGIN_EMAIL, LOGIN_IP, REGISTER_IP } from "../http/rateLimit.ts";
import { invalidHook, rateLimited } from "../http/validate.ts";
import { changePassword, registerUser, toGlasses, toProfile, verifyCredentials } from "../services/account.ts";

/**
 * 登录成功：建一条登录态写进 Cookie，返回要交给前端的内容。
 * 处理器要用 c.json() 直接返回它，响应类型才能传到前端。
 */
async function signIn(c: Context<AppEnv>, deps: Deps, user: User): Promise<{ user: UserProfile; settings: GlassesSettings }> {
  const [settings] = await deps.db.select().from(userSettings).where(eq(userSettings.userId, user.id));
  const ip = clientIp(c);
  const session = await createSession(deps.db, user.id, deps.config.sessionTtlMs, { userAgent: c.req.header("user-agent"), ip });
  setSessionCookie(c, session.token, session.expiresAt, deps.config.cookieSecure);
  return { user: toProfile(user), settings: toGlasses(settings) };
}

/**
 * /api/auth 下的接口。
 * 必须用链式写法把路由类型累积下来：前端靠它推断每个接口的入参和返回值。
 */
export function authRoutes(deps: Deps) {
  const guarded = requireAuth(deps);
  const ipOf = (c: Context<AppEnv>) => clientIp(c) ?? "?";

  return (
    new Hono<AppEnv>()
      /** 注册页要知道当前是不是邀请码制 */
      .get("/options", (c) => c.json({ registration: deps.config.registrationMode }))

      .post("/register", zValidator("json", registerSchema, invalidHook), async (c) => {
        const limit = deps.limiter.take(`register:ip:${ipOf(c)}`, REGISTER_IP);
        if (!limit.ok) rateLimited(limit.retryAfterSec);
        const user = await registerUser(deps.db, c.req.valid("json"), deps.config.registrationMode);
        return c.json(await signIn(c, deps, user), 201);
      })

      .post("/login", zValidator("json", loginSchema, invalidHook), async (c) => {
        const body = c.req.valid("json");
        // 两个维度都限：按 IP 防撞库，按邮箱防盯着一个账号试
        const byIp = deps.limiter.take(`login:ip:${ipOf(c)}`, LOGIN_IP);
        const byEmail = deps.limiter.take(`login:email:${body.email}`, LOGIN_EMAIL);
        if (!byIp.ok || !byEmail.ok) rateLimited(Math.max(byIp.retryAfterSec, byEmail.retryAfterSec));
        const user = await verifyCredentials(deps.db, body.email, body.password);
        if (!user) fail(401, "bad_credentials", "邮箱或密码不对");
        deps.limiter.reset(`login:email:${body.email}`);
        return c.json(await signIn(c, deps, user));
      })

      .post("/logout", guarded, async (c) => {
        await deleteSession(deps.db, c.get("token"));
        clearSessionCookie(c, deps.config.cookieSecure);
        return c.body(null, 204);
      })

      .post(
        "/change-password",
        guarded,
        zValidator("json", changePasswordSchema, invalidHook),
        async (c) => {
          await changePassword(deps.db, auth(c).user.id, c.req.valid("json"));
          // 密码改了，别的设备全部下线，当前这台保持登录
          await deleteOtherSessions(deps.db, auth(c).user.id, c.get("token"));
          return c.body(null, 204);
        },
      )

      .post("/revoke-others", guarded, async (c) =>
        c.json({ revoked: await deleteOtherSessions(deps.db, auth(c).user.id, c.get("token")) }),
      )
  );
}

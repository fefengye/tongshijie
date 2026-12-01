import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context, MiddlewareHandler } from "hono";
import { loadSession, readSessionCookie, setSessionCookie, type SessionUser } from "../auth/session.ts";
import type { Db } from "../db/client.ts";
import type { Config } from "../env.ts";
import { errorBody } from "./errors.ts";
import type { RateLimiter } from "./rateLimit.ts";

/** 处理一个请求要用到的东西：数据库、配置、限速器 */
export interface Deps {
  db: Db;
  config: Config;
  limiter: RateLimiter;
}

/** 请求处理过程中可以挂到上下文里的东西 */
export interface AppEnv {
  Variables: {
    auth: SessionUser;
    token: string;
  };
}

/** 已通过 requireAuth 的请求：当前登录的人 */
export function auth(c: Context<AppEnv>): SessionUser {
  return c.get("auth");
}

/** 发请求的 IP。拿不到时（比如测试）返回 undefined */
export function clientIp(c: Context<AppEnv>): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

/** 没登录的请求一律 401；登录了就把当前用户挂到上下文上 */
export function requireAuth(deps: Deps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = readSessionCookie(c);
    const found = token ? await loadSession(deps.db, token, deps.config.sessionTtlMs) : null;
    if (!token || !found) return c.json(errorBody("unauthorized", "请先登录"), 401);
    if (found.renewed) setSessionCookie(c, token, found.auth.session.expiresAt, deps.config.cookieSecure);
    c.set("auth", found.auth);
    c.set("token", token);
    await next();
  };
}

/**
 * 防跨站请求伪造：改状态的请求必须带自定义请求头 x-eye-request。
 * 别的网站发的表单带不了它，浏览器也会把这类请求标成 cross-site。
 */
export const csrf: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next();
  if (c.req.header("sec-fetch-site") === "cross-site" || c.req.header("x-eye-request") !== "1") {
    return c.json(errorBody("forbidden", "请求来源不被允许"), 403);
  }
  await next();
}

export const baseHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  c.header("Cache-Control", "no-store");
};

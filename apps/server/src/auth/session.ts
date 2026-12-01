import { createHash, randomBytes } from "node:crypto";
import { and, eq, lt, ne } from "drizzle-orm";
import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { Db } from "../db/client.ts";
import { authSessions, userSettings, users } from "../db/schema.ts";

export const COOKIE = "eye_session";
const DAY = 86_400_000;

export type User = typeof users.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type AuthSession = typeof authSessions.$inferSelect;

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** 数据库里只存令牌的哈希：库被读走，也拿不到能用的登录态 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** 当前登录的人：账号、同步的设置和这条登录态 */
export interface SessionUser {
  user: User;
  settings: UserSettings;
  session: AuthSession;
}

export async function createSession(
  db: Db,
  userId: string,
  ttlMs: number,
  meta: { userAgent?: string; ip?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  await db.insert(authSessions).values({
    tokenHash: hashToken(token),
    userId,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });
  // 顺手清掉早已过期的登录态，省得表越长越大
  await db.delete(authSessions).where(lt(authSessions.expiresAt, now));
  return { token, expiresAt };
}

/**
 * 按令牌找出登录态，过期或不存在返回 null。
 * 距上次续期满一天就续一次：把到期时间往后推，并要求调用方重设 Cookie。
 */
export async function loadSession(db: Db, token: string, ttlMs: number): Promise<{ auth: SessionUser; renewed: boolean } | null> {
  const tokenHash = hashToken(token);
  const rows = await db
    .select({ user: users, settings: userSettings, session: authSessions })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .innerJoin(userSettings, eq(userSettings.userId, authSessions.userId))
    .where(eq(authSessions.tokenHash, tokenHash))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const now = Date.now();
  if (row.session.expiresAt.getTime() <= now) {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
    return null;
  }
  if (now - row.session.lastSeenAt.getTime() < DAY) return { auth: row, renewed: false };
  const expiresAt = new Date(now + ttlMs);
  await db
    .update(authSessions)
    .set({ lastSeenAt: new Date(now), expiresAt })
    .where(eq(authSessions.tokenHash, tokenHash));
  return { auth: { ...row, session: { ...row.session, expiresAt } }, renewed: true };
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
}

/** 删掉这个人在其它设备上的登录态（当前这条保留），返回删了几条 */
export async function deleteOtherSessions(db: Db, userId: string, keepToken: string): Promise<number> {
  const rows = await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, userId), ne(authSessions.tokenHash, hashToken(keepToken))))
    .returning({ tokenHash: authSessions.tokenHash });
  return rows.length;
}

export async function deleteAllSessions(db: Db, userId: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.userId, userId));
}

const cookieOptions = (secure: boolean) => ({ path: "/", httpOnly: true, sameSite: "Lax" as const, secure });

export function setSessionCookie(c: Context, token: string, expiresAt: Date, secure: boolean): void {
  setCookie(c, COOKIE, token, { ...cookieOptions(secure), expires: expiresAt });
}

export function clearSessionCookie(c: Context, secure: boolean): void {
  setCookie(c, COOKIE, "", { ...cookieOptions(secure), maxAge: 0 });
}

export function readSessionCookie(c: Context): string | undefined {
  return getCookie(c, COOKIE);
}

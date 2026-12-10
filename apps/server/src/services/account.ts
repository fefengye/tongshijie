import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { ChangePasswordInput, GlassesPatch, GlassesSettings, ProfilePatch, RegisterInput, UserProfile } from "@eye/shared";
import { hashPassword, verifyPassword } from "../auth/password.ts";
import { deleteAllSessions } from "../auth/session.ts";
import type { Db } from "../db/client.ts";
import { users, userSettings, type User, type UserSettings } from "../db/schema.ts";
import type { RegistrationMode } from "../env.ts";
import { ApiError } from "../http/errors.ts";
import { consumeInvite, normalizeInvite } from "./invites.ts";
import { createDefaultPlan } from "./plans.ts";

export function toProfile(u: User): UserProfile {
  return {
    id: u.id,
    email: u.email,
    nickname: u.nickname,
    nonDominantEye: u.nonDominantEye,
    phoria: u.phoria,
    createdAt: u.createdAt.toISOString(),
  };
}

export function toGlasses(s: UserSettings): GlassesSettings {
  return { redEye: s.redEye, filter: s.filter, level: { left: s.levelLeft, right: s.levelRight } };
}

/** 注册：建账号和它的设置行，凭邀请码时在同一个事务里用掉邀请码 */
export async function registerUser(db: Db, input: RegisterInput, mode: RegistrationMode): Promise<User> {
  const invite = mode === "invite" ? normalizeInvite(input.inviteCode) : null;
  if (mode === "invite" && !invite) throw new ApiError(400, "invalid", "请输入邀请码", { inviteCode: "请输入邀请码" });
  const passwordHash = await hashPassword(input.password);
  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({ email: input.email, passwordHash, phoria: input.phoria ?? null }).returning();
      await tx.insert(userSettings).values({ userId: user.id });
      // 新账号按隐斜类型自带一份默认计划，大厅的今日卡片马上就有内容
      await createDefaultPlan(tx, user.id, user.phoria);
      if (invite) await consumeInvite(tx, invite, user.id);
      return user;
    });
  } catch (err) {
    // 唯一索引冲突。drizzle 会把数据库的原始错误包在 cause 里
    const e = err as { code?: string; cause?: { code?: string } };
    if ((e.cause?.code ?? e.code) === "23505") throw new ApiError(409, "email_taken", "这个邮箱已经注册过");
    throw err;
  }
}

let dummyHash: string | null = null;

/** 校验邮箱和密码。查无此人时也走一遍哈希运算，让"账号不存在"和"密码不对"耗时一样 */
export async function verifyCredentials(db: Db, email: string, password: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  dummyHash ??= await hashPassword(randomBytes(16).toString("hex"));
  const ok = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  return user && ok ? user : null;
}

/** 修改密码。当前密码不对或新密码与现在相同时抛 400，并带上是哪个字段的问题 */
export async function changePassword(db: Db, userId: string, input: ChangePasswordInput): Promise<void> {
  const { currentPassword, newPassword } = input;
  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  const invalid = (fields: Record<string, string>) => new ApiError(400, "invalid", "提交的内容有误", fields);
  if (!row || !(await verifyPassword(currentPassword, row.hash))) throw invalid({ currentPassword: "当前密码不对" });
  if (await verifyPassword(newPassword, row.hash)) throw invalid({ newPassword: "新密码不能和现在的密码一样" });
  await db.update(users).set({ passwordHash: await hashPassword(newPassword) }).where(eq(users.id, userId));
}

/** 只改传了的那几项资料，返回更新后的账号 */
export async function updateProfile(db: Db, userId: string, patch: ProfilePatch): Promise<User> {
  const values: Partial<typeof users.$inferInsert> = {};
  if ("nickname" in patch) values.nickname = patch.nickname || null;
  if ("nonDominantEye" in patch) values.nonDominantEye = patch.nonDominantEye;
  if ("phoria" in patch) values.phoria = patch.phoria;
  const [user] = await db.update(users).set(values).where(eq(users.id, userId)).returning();
  return user;
}

/** 只改传了的那几项眼镜设置，返回更新后的设置 */
export async function updateGlasses(db: Db, userId: string, patch: GlassesPatch): Promise<UserSettings> {
  const values: Partial<typeof userSettings.$inferInsert> = { updatedAt: new Date() };
  if (patch.redEye) values.redEye = patch.redEye;
  if (patch.filter) values.filter = patch.filter;
  if (patch.level) {
    values.levelLeft = patch.level.left;
    values.levelRight = patch.level.right;
  }
  const [settings] = await db.update(userSettings).set(values).where(eq(userSettings.userId, userId)).returning();
  return settings;
}

/** 管理员重置密码：换成新密码，并让这个账号的所有设备下线 */
export async function resetPassword(db: Db, email: string, newPassword: string): Promise<User | null> {
  const passwordHash = await hashPassword(newPassword);
  const [user] = await db
    .update(users)
    .set({ passwordHash })
    .where(eq(users.email, email.trim().toLowerCase()))
    .returning();
  if (user) await deleteAllSessions(db, user.id);
  return user ?? null;
}

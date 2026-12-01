import { randomInt } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { inviteCodes, inviteUses, users } from "../db/schema.ts";
import { ApiError } from "../http/errors.ts";

/** 去掉 0/O、1/I：口头传达时不容易听错 */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LENGTH = 10;

/** 生成一个邀请码，形如 ABCDE-FGHJK（库里存不带连字符的形式） */
export function generateInvite(): string {
  const chars = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

/** 把用户输入的邀请码规整成库里的形式：去掉空格和连字符、转大写。格式不对返回 null */
export function normalizeInvite(raw: string | undefined | null): string | null {
  const code = (raw ?? "").replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z0-9]{6,20}$/.test(code) ? code : null;
}

export function displayInvite(code: string): string {
  return code.length === LENGTH ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}

export async function createInvite(db: Db, opts: { maxUses?: number; days?: number } = {}): Promise<string> {
  const code = normalizeInvite(generateInvite()) as string;
  await db.insert(inviteCodes).values({
    code,
    maxUses: opts.maxUses ?? 1,
    expiresAt: opts.days ? new Date(Date.now() + opts.days * 86_400_000) : null,
  });
  return displayInvite(code);
}

/**
 * 在注册的事务里用掉一个邀请码：锁住这一行、检查是否还能用、记一次使用。
 * 不能用就抛 400，调用方的事务会随之回滚。
 */
export async function consumeInvite(tx: Db, code: string, userId: string): Promise<void> {
  const rows = await tx.select().from(inviteCodes).where(eq(inviteCodes.code, code)).for("update");
  const invite = rows[0];
  const usable = invite && !invite.revokedAt && invite.usedCount < invite.maxUses && (!invite.expiresAt || invite.expiresAt.getTime() > Date.now());
  if (!invite || !usable) throw new ApiError(400, "invalid_invite", "邀请码无效或已经用过");
  await tx.update(inviteCodes).set({ usedCount: invite.usedCount + 1 }).where(eq(inviteCodes.code, code));
  await tx.insert(inviteUses).values({ code, userId });
}

export interface InviteView {
  code: string;
  maxUses: number;
  usedCount: number;
  expiresAt: Date | null;
  revokedAt: Date | null;
  usedBy: string[];
}

export async function listInvites(db: Db): Promise<InviteView[]> {
  const rows = await db
    .select({
      code: inviteCodes.code,
      maxUses: inviteCodes.maxUses,
      usedCount: inviteCodes.usedCount,
      expiresAt: inviteCodes.expiresAt,
      revokedAt: inviteCodes.revokedAt,
      email: users.email,
    })
    .from(inviteCodes)
    .leftJoin(inviteUses, eq(inviteUses.code, inviteCodes.code))
    .leftJoin(users, eq(users.id, inviteUses.userId))
    .orderBy(desc(inviteCodes.createdAt));
  const out = new Map<string, InviteView>();
  for (const r of rows) {
    let view = out.get(r.code);
    if (!view) {
      view = { code: displayInvite(r.code), maxUses: r.maxUses, usedCount: r.usedCount, expiresAt: r.expiresAt, revokedAt: r.revokedAt, usedBy: [] };
      out.set(r.code, view);
    }
    if (r.email) view.usedBy.push(r.email);
  }
  return [...out.values()];
}

/** 作废一个邀请码，返回是否找到了它 */
export async function revokeInvite(db: Db, rawCode: string): Promise<boolean> {
  const code = normalizeInvite(rawCode);
  if (!code) return false;
  const rows = await db
    .update(inviteCodes)
    .set({ revokedAt: sql`now()` })
    .where(eq(inviteCodes.code, code))
    .returning({ code: inviteCodes.code });
  return rows.length > 0;
}

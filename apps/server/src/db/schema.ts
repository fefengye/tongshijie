import { boolean, date, index, inet, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { EYES, FILTER_KINDS } from "@eye/shared";

const at = (name: string) => timestamp(name, { withTimezone: true });

/** 账号。邮箱统一存成小写 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    nickname: text("nickname"),
    /** 非主视眼，只是资料 */
    nonDominantEye: text("non_dominant_eye", { enum: EYES }),
    createdAt: at("created_at")
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

/** 眼镜设置：跟着账号走。观看距离、尺子校准是设备相关的，只存在浏览器里 */
export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  redEye: text("red_eye", { enum: EYES })
    .notNull()
    .default("left"),
  filter: text("filter", { enum: FILTER_KINDS })
    .notNull()
    .default("red-cyan"),
  levelLeft: real("level_left").notNull().default(1),
  levelRight: real("level_right").notNull().default(1),
  updatedAt: at("updated_at")
    .notNull()
    .defaultNow(),
});

/** 登录态。只存令牌的哈希，不存令牌本身 */
export const authSessions = pgTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: at("created_at")
    .notNull()
    .defaultNow(),
  lastSeenAt: at("last_seen_at")
    .notNull()
    .defaultNow(),
  expiresAt: at("expires_at").notNull(),
  userAgent: text("user_agent"),
  ip: inet("ip"),
});

/** 邀请码。code 存去掉连字符的大写形式 */
export const inviteCodes = pgTable("invite_codes", {
  code: text("code").primaryKey(),
  maxUses: integer("max_uses").notNull().default(1),
  usedCount: integer("used_count").notNull().default(0),
  expiresAt: at("expires_at"),
  createdAt: at("created_at")
    .notNull()
    .defaultNow(),
  revokedAt: at("revoked_at"),
});

/** 谁用了哪个邀请码 */
export const inviteUses = pgTable(
  "invite_uses",
  {
    code: text("code")
      .notNull()
      .references(() => inviteCodes.code, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    usedAt: at("used_at")
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.code, t.userId] })],
);

/**
 * 训练记录，一场一条。id 由客户端生成，断网补传时按 (user_id, id) 去重，
 * 所以主键是这两列的组合而不是 id 单独一列。
 */
export const trainingSessions = pgTable(
  "training_sessions",
  {
    id: uuid("id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: text("game_id").notNull(),
    /** 客户端报告的结束时间 */
    endedAt: at("ended_at").notNull(),
    /** 服务器收到的时间 */
    receivedAt: at("received_at")
      .notNull()
      .defaultNow(),
    /** 用户设备上的日历日，计划和日历都按它归天 */
    localDate: date("local_date", { mode: "string" }).notNull(),
    seconds: integer("seconds").notNull(),
    score: integer("score").notNull(),
    /** 各游戏自己的指标，如 peak、bo、threshold */
    metrics: jsonb("metrics").$type<Record<string, number>>().notNull(),
    /** 当时选的参数，如集合负荷 */
    options: jsonb("options")
      .$type<Record<string, number>>()
      .notNull()
      .$defaultFn(() => ({})),
    /** 用户是否点了"结束并结算" */
    early: boolean("early").notNull().default(false),
    planId: uuid("plan_id"),
    planStep: integer("plan_step"),
    /** 当时的眼镜和距离设置 */
    settingsSnapshot: jsonb("settings_snapshot").$type<Record<string, unknown>>(),
    appVersion: text("app_version"),
    /** 是否从浏览器本地导入 */
    imported: boolean("imported").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index("training_sessions_user_date_idx").on(t.userId, t.localDate),
    index("training_sessions_user_game_idx").on(t.userId, t.gameId),
  ],
);

export type User = typeof users.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type AuthSession = typeof authSessions.$inferSelect;
export type TrainingSession = typeof trainingSessions.$inferSelect;

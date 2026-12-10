import { boolean, date, bigserial, index, inet, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { EYES, FILTER_KINDS, PHORIAS, type PlanStep } from "@eye/shared";

const at = (name: string) => timestamp(name, { withTimezone: true });

/** 账号。邮箱统一存成小写 */
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    nickname: text("nickname"),
    /** 非主视眼。有的游戏把关键的画面交给它看（练弱眼） */
    nonDominantEye: text("non_dominant_eye", { enum: EYES }),
    /** 隐斜类型：外隐斜还是内隐斜。没选过的是 null */
    phoria: text("phoria", { enum: PHORIAS }),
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
    /** 从计划入口启动时记下是哪个计划的第几步 */
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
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
    index("training_sessions_plan_day_idx").on(t.planId, t.localDate),
  ],
);

export type PlanStatus = "active" | "paused" | "ended";

/**
 * 训练计划。steps、perDay、weekdays 是当前的版本；
 * 改动只影响之后，过去的规则记在 plan_revisions 里。
 */
export const plans = pgTable(
  "plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** 第几个计划，也就是"第几阶段" */
    seq: integer("seq").notNull(),
    name: text("name").notNull(),
    steps: jsonb("steps").$type<PlanStep[]>().notNull(),
    /** 每天完成几遍 */
    perDay: integer("per_day").notNull(),
    /** 练习日，0 表示周日 */
    weekdays: jsonb("weekdays").$type<number[]>().notNull(),
    /** 累计完成多少遍后自动结束 */
    totalTarget: integer("total_target"),
    status: text("status", { enum: ["active", "paused", "ended"] })
      .notNull()
      .default("active"),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    endsOn: date("ends_on", { mode: "string" }),
    endReason: text("end_reason", { enum: ["manual", "target"] }),
    createdAt: at("created_at")
      .notNull()
      .defaultNow(),
    updatedAt: at("updated_at")
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("plans_user_seq_idx").on(t.userId, t.seq)],
);

/**
 * 计划在某个日期起生效的版本。创建、修改步骤或练习日、暂停、恢复时各记一条；
 * 暂停期间 weekdays 是空的。判断"某一天该不该练"用它。
 */
export const planRevisions = pgTable(
  "plan_revisions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    fromDate: date("from_date", { mode: "string" }).notNull(),
    steps: jsonb("steps").$type<PlanStep[]>().notNull(),
    perDay: integer("per_day").notNull(),
    weekdays: jsonb("weekdays").$type<number[]>().notNull(),
  },
  (t) => [index("plan_revisions_plan_from_idx").on(t.planId, t.fromDate)],
);

/**
 * 某个计划在某一天完成了几遍、做了几步。一场计划内的训练上报时算出来记下，
 * 之后改计划不会改动过去的日子。只增不减。
 */
export const planDays = pgTable(
  "plan_days",
  {
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    localDate: date("local_date", { mode: "string" }).notNull(),
    roundsDone: integer("rounds_done").notNull().default(0),
    /** 至少完成过一次的步骤数。做了但一遍都没完成的日子靠它显示成"部分完成" */
    stepsDone: integer("steps_done").notNull().default(0),
    /** 那天的目标遍数 */
    target: integer("target").notNull(),
    updatedAt: at("updated_at")
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.localDate] })],
);

export type User = typeof users.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;
export type AuthSession = typeof authSessions.$inferSelect;
export type TrainingSession = typeof trainingSessions.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type PlanRevision = typeof planRevisions.$inferSelect;

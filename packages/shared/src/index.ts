import { z } from "zod";

/**
 * 前后端共用的约定：类型、取值范围和表单校验。
 * 这里不能依赖浏览器或 Node 的接口，两边都要能直接引用。
 */

export type Eye = "left" | "right";
export type FilterKind = "red-cyan" | "red-green" | "red-blue";
/** 隐斜类型：外隐斜还是内隐斜 */
export type Phoria = "exo" | "eso";

export const EYES = ["left", "right"] as const;
export const FILTER_KINDS = ["red-cyan", "red-green", "red-blue"] as const;
export const PHORIAS = ["exo", "eso"] as const;
export const PHORIA_NAMES: Record<Phoria, string> = { exo: "外隐斜", eso: "内隐斜" };

/** 眼镜设置：跟着账号走（人和眼镜不会因为换设备而变） */
export interface GlassesSettings {
  /** 哪只眼睛透过红色镜片看 */
  redEye: Eye;
  filter: FilterKind;
  /** 每只眼图层的亮度，0.35–1 */
  level: Record<Eye, number>;
}

export interface UserProfile {
  id: string;
  email: string;
  nickname: string | null;
  /** 非主视眼。有的游戏把关键的画面交给它看（练弱眼）；没选过的是 null */
  nonDominantEye: Eye | null;
  /** 隐斜类型。还没确定（或者还没选过）是 null */
  phoria: Phoria | null;
  /** ISO 时间 */
  createdAt: string;
}

/** GET /api/me 的返回 */
export interface MeResponse {
  user: UserProfile;
  settings: GlassesSettings;
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const NICKNAME_MAX = 20;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `至少 ${PASSWORD_MIN} 位`)
  .max(PASSWORD_MAX, `最多 ${PASSWORD_MAX} 位`);

const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email("请输入有效的邮箱"));
const levelField = z.number().min(0.35, "亮度最低 35%").max(1, "亮度最高 100%");

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "请输入密码").max(PASSWORD_MAX),
});

export const registerSchema = z.object({
  email: emailField,
  password: passwordSchema,
  /** 邀请码制下必填，开放注册时忽略 */
  inviteCode: z.string().trim().max(40).optional(),
  /** 隐斜类型。不填就是还没确定 */
  phoria: z.enum(PHORIAS).nullable().optional(),
});

export const profilePatchSchema = z.object({
  nickname: z.string().trim().max(NICKNAME_MAX, `最多 ${NICKNAME_MAX} 个字`).nullable().optional(),
  nonDominantEye: z.enum(EYES).nullable().optional(),
  phoria: z.enum(PHORIAS).nullable().optional(),
});

export const glassesPatchSchema = z.object({
  redEye: z.enum(EYES).optional(),
  filter: z.enum(FILTER_KINDS).optional(),
  level: z.object({ left: levelField, right: levelField }).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "请输入当前密码").max(PASSWORD_MAX),
  newPassword: passwordSchema,
});

/** 各表单校验通过后的数据类型。前后端都用这几个，不再各写一遍 */
export type LoginInput = z.output<typeof loginSchema>;
export type RegisterInput = z.output<typeof registerSchema>;
export type ProfilePatch = z.output<typeof profilePatchSchema>;
export type GlassesPatch = z.output<typeof glassesPatchSchema>;
export type ChangePasswordInput = z.output<typeof changePasswordSchema>;

/** 页面表单做前端校验时用的类型 */
export type FormSchema<T> = z.ZodType<T>;

/** 校验失败时，把问题按字段名整理成 { 字段: 提示 }，同一字段只取第一条 */
export function fieldErrors(error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }> }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// ---------- 训练记录 ----------

const KEY_NAME = z.string().min(1).max(40);
const GAME_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** 一场训练上报的内容。id 由客户端生成，断网补传时靠它去重 */
export const sessionInputSchema = z.object({
  id: z.uuid("记录 ID 格式不对"),
  gameId: z.string().regex(GAME_ID, "游戏 ID 格式不对"),
  /** 结束时间，epoch 毫秒 */
  endedAt: z.number().int("结束时间不对").positive(),
  /** 用户设备上的日历日，YYYY-MM-DD。计划和日历都按它归天 */
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不对"),
  seconds: z.number().int().min(0).max(3 * 3600),
  score: z.number().int().min(-1_000_000).max(1_000_000),
  /** 各游戏自己的指标，如 peak、bo、threshold */
  metrics: z
    .record(KEY_NAME, z.number())
    .refine((m) => Object.keys(m).length <= 40, "指标太多"),
  /** 当时选的参数，如集合负荷 */
  options: z.record(KEY_NAME, z.number()).optional(),
  /** 用户是否点了"结束并结算" */
  early: z.boolean().optional(),
  planId: z.uuid().nullable().optional(),
  planStep: z.int().min(0).nullable().optional(),
  /** 当时的眼镜和距离设置 */
  settingsSnapshot: z
    .record(KEY_NAME, z.union([z.number(), z.string().max(60), z.boolean()]))
    .nullable().optional(),
  appVersion: z.string().max(30).optional(),
});

export type SessionInput = z.output<typeof sessionInputSchema>;

/** 一次上报。imported 表示这批是从浏览器本地导入的旧记录 */
export const sessionBatchSchema = z.object({
  sessions: z.array(sessionInputSchema).min(1, "没有要保存的记录").max(200, "一次最多上报 200 条"),
  imported: z.boolean().optional(),
});

export type SessionBatch = z.output<typeof sessionBatchSchema>;

export const sessionQuerySchema = z.object({
  game: z.string().regex(GAME_ID).optional(),
  /** plan = 计划内；free = 自由练习 */
  kind: z.enum(["all", "plan", "free"]).default("all"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** 上一页最后一条的位置：结束时间（毫秒）加点号加 id */
  cursor: z.string().max(80).optional(),
});

export type SessionQuery = z.output<typeof sessionQuerySchema>;

export const seriesQuerySchema = z.object({
  game: z.string().regex(GAME_ID),
  metric: z.string().min(1).max(40),
});

/** 服务器返回的一条训练记录。时间都是 ISO 字符串 */
export interface SessionView {
  id: string;
  gameId: string;
  endedAt: string;
  localDate: string;
  seconds: number;
  score: number;
  metrics: Record<string, number>;
  options: Record<string, number>;
  early: boolean;
  planId: string | null;
  planStep: number | null;
  imported: boolean;
}

export interface SessionPage {
  sessions: SessionView[];
  /** 还有更多时给出下一页的位置 */
  next: string | null;
}

/** 某个游戏的最近一场，和它各个指标历史上的最大值、最小值。最小值不算 0，没有正数时为 null */
export interface GameStat {
  last: { endedAt: string; metrics: Record<string, number> } | null;
  best: Record<string, { max: number; min: number | null }>;
}

/** 大厅和游戏起点要用的汇总 */
export interface Stats {
  count: number;
  /** 累计训练秒数 */
  seconds: number;
  /** 有训练的日历日，升序 */
  days: string[];
  /** 最近 60 天里每个日历日练了几场、多久 */
  perDay: Record<string, { count: number; seconds: number }>;
  byGame: Record<string, GameStat>;
}

export interface SeriesPoint {
  /** epoch 毫秒 */
  at: number;
  value: number;
}

/** 导出文件的内容 */
export interface ExportBundle {
  exportedAt: string;
  format: "eye-exercise-export";
  version: 1;
  user: UserProfile;
  settings: GlassesSettings;
  sessions: SessionView[];
  plans: PlanExport[];
}

/** 导出时每个计划带上它每天的完成情况和历次版本 */
export interface PlanExport extends PlanView {
  days: Array<{ date: string; roundsDone: number; stepsDone: number; target: number }>;
  revisions: Array<{ fromDate: string; steps: PlanStep[]; perDay: number; weekdays: number[] }>;
}

// ---------- 计划 ----------

/** 一步：一个游戏，加可选的集合负荷（棱镜度） */
export const planStepSchema = z.object({
  gameId: z.string().regex(GAME_ID, "游戏 ID 格式不对"),
  load: z.number().int().min(0).max(16).optional(),
});

export interface PlanStep {
  gameId: string;
  load?: number;
}

/** 一份计划的全部内容 */
export const planInputSchema = z.object({
  name: z.string().trim().min(1, "请给计划起个名字").max(30, "名字最多 30 个字"),
  steps: z.array(planStepSchema).min(1, "至少要有一个步骤").max(20, "最多 20 个步骤"),
  /** 每天完成几遍 */
  perDay: z.number().int().min(1).max(4),
  /** 练习日，0 表示周日 */
  weekdays: z.array(z.number().int().min(0).max(6)).min(1, "至少选一个练习日").max(7),
  /** 总目标：累计完成多少遍后自动结束。不填是无期限 */
  totalTarget: z.number().int().min(1).max(1000).nullable(),
});

export type PlanInput = z.output<typeof planInputSchema>;

export const planPatchSchema = planInputSchema.partial();

export type PlanPatch = z.output<typeof planPatchSchema>;

/** 日历日，YYYY-MM-DD */
export const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不对");
/** 年月，YYYY-MM */
export const monthField = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "月份格式不对");

// 修改、暂停、恢复、结束的请求体里带上设备上的今天。新建计划和各种查询用查询参数 today
export const planPatchWithDateSchema = planPatchSchema.extend({ today: dateField });
export const planDateBodySchema = z.object({ today: dateField });
export const calendarQuerySchema = z.object({ month: monthField, today: dateField });
export const todayQuerySchema = z.object({ today: dateField });

export type PlanStatus = "active" | "paused" | "ended";

export interface PlanView {
  id: string;
  /** 第几个计划，也就是"第几阶段" */
  seq: number;
  name: string;
  steps: PlanStep[];
  perDay: number;
  weekdays: number[];
  totalTarget: number | null;
  status: PlanStatus;
  startsOn: string;
  endsOn: string | null;
  endReason: "manual" | "target" | null;
  /** 累计完成了几遍 */
  roundsDone: number;
  createdAt: string;
  updatedAt: string;
}

/** 今天在这个计划上的进度 */
export interface TodayProgress {
  date: string;
  /** 今天完成了几遍 */
  roundsDone: number;
  /** 当天的目标遍数 */
  perDay: number;
  /** 今天是不是练习日，并且计划在进行中 */
  scheduled: boolean;
  /** 每一步今天完成了几次 */
  stepCounts: number[];
  /** 接着该练第几步，也就是下一遍里第一个还没完成的；今天不用再练、休息日或暂停时为 null */
  resumeStep: number | null;
}

export interface CurrentPlan {
  plan: PlanView;
  today: TodayProgress;
}

export type DayState = "full" | "partial" | "missed" | "rest" | "upcoming" | "out";

export interface CalendarDay {
  date: string;
  state: DayState;
  /** 那天完成了几遍 */
  rounds: number;
}

export interface PlanCalendar {
  month: string;
  days: CalendarDay[];
}

const DEFAULT_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

/** 新账号默认得到的计划，按隐斜类型各一份。中间那一步换成这个人该多练的方向 */
export const DEFAULT_PLANS = {
  exo: {
    name: "外隐斜日常流程",
    steps: [{ gameId: "trace-lines" }, { gameId: "hold-converge" }, { gameId: "vergence-range" }, { gameId: "near-balls" }],
    perDay: 1,
    weekdays: DEFAULT_WEEKDAYS,
    totalTarget: null,
  },
  eso: {
    name: "内隐斜日常流程",
    steps: [{ gameId: "trace-lines" }, { gameId: "hold-diverge" }, { gameId: "vergence-range" }, { gameId: "near-balls" }],
    perDay: 1,
    weekdays: DEFAULT_WEEKDAYS,
    totalTarget: null,
  },
  /** 还没确定隐斜类型：两边都练的流程，不偏向哪一个方向 */
  unset: {
    name: "基础流程",
    steps: [{ gameId: "trace-lines" }, { gameId: "vergence-range" }, { gameId: "near-balls" }],
    perDay: 1,
    weekdays: DEFAULT_WEEKDAYS,
    totalTarget: null,
  },
} satisfies Record<Phoria | "unset", PlanInput>;

export function defaultPlanOf(phoria: Phoria | null): PlanInput {
  return DEFAULT_PLANS[phoria ?? "unset"];
}

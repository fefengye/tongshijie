import { z } from "zod";

/**
 * 前后端共用的约定：类型、取值范围和表单校验。
 * 这里不能依赖浏览器或 Node 的接口，两边都要能直接引用。
 */

export type Eye = "left" | "right";
export type FilterKind = "red-cyan" | "red-green" | "red-blue";

export const EYES = ["left", "right"] as const;
export const FILTER_KINDS = ["red-cyan", "red-green", "red-blue"] as const;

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
  /** 非主视眼，只是资料，不影响训练逻辑 */
  nonDominantEye: Eye | null;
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
});

export const profilePatchSchema = z.object({
  nickname: z.string().trim().max(NICKNAME_MAX, `最多 ${NICKNAME_MAX} 个字`).nullable().optional(),
  nonDominantEye: z.enum(EYES).nullable().optional(),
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

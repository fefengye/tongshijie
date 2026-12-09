import type { PlanInput, PlanStep } from "@eye/shared";
import { fieldErrors, planInputSchema } from "@eye/shared";

export interface PlanFormValue {
  name: string;
  steps: PlanStep[];
  perDay: number;
  weekdays: number[];
  /** 总目标输入框里的原文。空的表示没有期限 */
  totalTarget: string;
}

/** 每个输入框下面要写的话。键是表单里的字段名 */
export type PlanFormErrors = Record<string, string>;

const TOTAL_HINT = "填 1 到 1000 之间的整数，不填表示没有期限";

/** 输入框里打出来的总目标（遍）。输入框自己拦住了字母，但拦不住 0、小数和超过 1000 的数 */
export function parseTotalTarget(text: string): { value: number | null; error: string | null } {
  const value = Number(text.trim());
  if (text.trim() !== "" && Number.isInteger(value) && value >= 1 && value <= 1000) return { value, error: null };
  return { value: null, error: text.trim() === "" ? null : TOTAL_HINT };
}

/** 表单里报错时要标注的输入框 */
export const FIELDS = ["name", "steps", "perDay", "weekdays", "totalTarget"];

/** 校验规则和接口报的字段名归到表单的输入框上：某一步有问题时报的是 steps.0.gameId 这样的名字，归到「每天练什么」下面 */
function toFormErrors(reported: Record<string, string>): PlanFormErrors {
  const out: PlanFormErrors = {};
  for (const [key, message] of Object.entries(reported)) {
    const field = key.split(".")[0] ?? "";
    if (FIELDS.includes(field) && !(field in out)) out[field] = message;
  }
  return out;
}

/** 读一遍表单。有问题时 errors 里是每个输入框下面要写的话；没问题时 input 是可以提交的内容 */
export function readPlanForm(form: PlanFormValue): { input: PlanInput | null; errors: PlanFormErrors } {
  const total = parseTotalTarget(form.totalTarget);
  const candidate = {
    name: form.name.trim(),
    steps: form.steps.map((s) => ({ ...s })),
    perDay: form.perDay,
    weekdays: [...form.weekdays].sort((a, b) => a - b),
    // 总目标填得不对时让校验规则也报一项，占住位置，下面换成中文说明
    totalTarget: total.error ? Number.NaN : total.value,
  };
  const parsed = planInputSchema.safeParse(candidate);
  if (parsed.success) return { input: parsed.data, errors: {} };
  const errors = toFormErrors(fieldErrors(parsed.error));
  if (total.error) errors.totalTarget = total.error;
  return { input: null, errors };
}

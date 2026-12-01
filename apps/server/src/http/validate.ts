import type { Context } from "hono";
import { fieldErrors } from "@eye/shared";
import { ApiError, fail } from "./errors.ts";

type Issues = Parameters<typeof fieldErrors>[0]["issues"];

/** 给 zValidator 用的钩子：请求体校验不过时，抛出带字段说明的 400 */
export function invalidHook(result: { success: boolean; error?: { issues: Issues } }, _c: Context): void {
  if (!result.success) throw new ApiError(400, "invalid", "提交的内容有误", fieldErrors(result.error ?? { issues: [] }));
}

/** 触发限速：返回 429，并告诉客户端多久后可以重试 */
export function rateLimited(retryAfterSec: number): never {
  fail(429, "rate_limited", "尝试次数太多，请过几分钟再试", undefined, { "Retry-After": String(retryAfterSec) });
}

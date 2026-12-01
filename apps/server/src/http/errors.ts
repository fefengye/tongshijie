import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * 接口主动拒绝请求时抛出：带上状态码、给程序判断的 code 和给人看的说明。
 * 处理器只返回成功的响应，拒绝一律抛这个——这样每个接口的响应类型只有成功那一种。
 */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  /** 按字段名给出的具体问题，表单可以直接显示在对应输入框旁边 */
  readonly fields?: Record<string, string>;
  /** 要随响应一起返回的响应头，比如限速时的 Retry-After */
  readonly headers?: Record<string, string>;

  constructor(status: ContentfulStatusCode, code: string, message: string, fields?: Record<string, string>, headers?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.headers = headers;
  }
}

export function fail(status: ContentfulStatusCode, code: string, message: string, fields?: Record<string, string>, headers?: Record<string, string>): never {
  throw new ApiError(status, code, message, fields, headers);
}

/** 所有错误响应的统一格式 */
export function errorBody(code: string, message: string, fields?: Record<string, string>) {
  return { error: { code, message, ...(fields ? { fields } : {}) } };
}

export function onError(err: unknown, c: Context): Response {
  if (err instanceof ApiError) {
    for (const [name, value] of Object.entries(err.headers ?? {})) c.header(name, value);
    return c.json(errorBody(err.code, err.message, err.fields), err.status);
  }
  console.error(err);
  return c.json(errorBody("internal", "服务器出了点问题，请稍后再试"), 500);
}

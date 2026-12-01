import { hc } from "hono/client";
import type { AppType } from "@eye/server";

/** 连不上服务器：网络断了，或者服务没有启动 */
export class NetworkError extends Error {
  constructor() {
    super("连不上服务器，请检查网络或服务是否已启动");
    this.name = "NetworkError";
  }
}

/** 服务器拒绝了请求：status 是 HTTP 状态码，code 给程序判断，message 和 fields 给人看 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/**
 * 接口的入参和返回值类型来自服务端的路由定义。
 * @eye/server 只在类型层面被引用，不会被打进页面。
 * 默认带上 X-Eye-Request：服务器要求改状态的请求自带这个头，别的网站伪造不出来。
 */
export const client = hc<AppType>("/", { headers: { "X-Eye-Request": "1" } });

/** 接口响应里用得到的部分。ClientResponse 满足它 */
export interface Reply<T = unknown> {
  ok: boolean;
  status: number;
  json(): Promise<T>;
}

let onUnauthorized: (() => void) | null = null;

/** 任何接口返回 401 时要通知登录状态：这个浏览器已经掉线了 */
export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

async function toError(res: Reply): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null;
  if (res.status === 401) onUnauthorized?.();
  return new ApiError(res.status, body?.error?.code ?? "error", body?.error?.message ?? `请求失败（${res.status}）`, body?.error?.fields ?? {});
}

/** 发请求并解析返回的 JSON，类型从接口定义推出来。失败时抛 ApiError 或 NetworkError */
export async function request<T>(send: () => Promise<Reply<T>>): Promise<T> {
  let res: Reply<T>;
  try {
    res = await send();
  } catch {
    throw new NetworkError();
  }
  if (!res.ok) throw await toError(res);
  return res.json();
}

/** 发不关心返回内容的请求（比如退出登录），只看成功与否 */
export async function perform(send: () => Promise<Reply>): Promise<void> {
  let res: Reply;
  try {
    res = await send();
  } catch {
    throw new NetworkError();
  }
  if (!res.ok) throw await toError(res);
}

/** 把错误变成给人看的一句话 */
export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : "出了点问题，请稍后再试";
}

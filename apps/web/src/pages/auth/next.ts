import type { LocationQuery, RouteLocationRaw } from "vue-router";
import { safeNext } from "@/core/router";

/** 地址里 next 的第一个值：登录（注册）以后要回去的页面。只认站内的路径（见 core/router 的 safeNext），没有就回大厅 */
export function nextOf(query: LocationQuery): string {
  const raw = query.next;
  return safeNext(Array.isArray(raw) ? raw[0] : raw);
}

/** 登录页和注册页之间互相跳的地址：把 next 带过去，从另一页登录（注册）完还能回到原来要去的页面 */
export function altTo(path: "/login" | "/register", next: string): RouteLocationRaw {
  return next === "/" ? path : { path, query: { next } };
}

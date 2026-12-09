/** 不需要登录就能看的页面 */
const PUBLIC = new Set(["/", "/home", "/login", "/register"]);

/** 登录后要去的页面：只认站内的相对路径，防止被带去别的网站 */
export function safeNext(raw: string | null | undefined): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

export interface Redirect {
  path: string;
  query?: Record<string, string>;
}

/**
 * 打开一个地址时要不要先改去别处，不用就返回 null。
 * - 没登录的人打开要登录的页面：先去登录，登录后回到原来要去的页面。根地址不用去：没登录的人看到的是首页
 * - 已登录的人打开登录页、注册页：直接回大厅，或者 next 指定的页面
 * - 旧的 #/settings 和 #/account?go=device：直达「我的」里的本机设置
 */
export function entryRedirect(path: string, query: Record<string, string | undefined>, signedIn: boolean): Redirect | null {
  if (path === "/settings" || (path === "/account" && query.go === "device")) return { path: "/account/device" };
  if (!signedIn) return PUBLIC.has(path) ? null : { path: "/login", query: { next: path } };
  if (path === "/login" || path === "/register") return { path: safeNext(query.next) };
  return null;
}

/** 「我的」页的菜单项，顺序就是菜单里的顺序。地址里写的是这些 key：#/account/device */
export const ACCOUNT_TABS = ["security", "profile", "glasses", "device", "data"] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];

/** 地址第二段对应的菜单项。没写或认不出就是第一项 */
export function accountTab(segment: string | undefined): AccountTab {
  return ACCOUNT_TABS.find((t) => t === segment) ?? ACCOUNT_TABS[0];
}

/** 去另一个页面。地址没变的话通知一声，正在显示的页面自己重画（比如操作完刷新本页的内容） */
export function navigate(to: string): void {
  const hash = to.startsWith("#") ? to : `#${to}`;
  if (location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    location.hash = hash;
  }
}

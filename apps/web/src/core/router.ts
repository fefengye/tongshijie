export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, search = ""] = raw.split("?");
  return {
    path,
    segments: path.split("/").filter(Boolean),
    query: new URLSearchParams(search),
  };
}

/** 不需要登录就能看的页面 */
const PUBLIC = new Set(["login", "register", "home"]);

/**
 * 没登录的人打开这个地址时要先去的登录页，登录后回到原来要去的页面。不用登录就返回 null。
 * 根地址也算不用：没登录的人打开它看到的就是首页。
 */
export function loginRedirect(r: Route): string | null {
  if (r.path === "/" || PUBLIC.has(r.segments[0])) return null;
  return `#/login?next=${encodeURIComponent(r.path)}`;
}

/** 「我的」页的菜单项，顺序就是菜单里的顺序。地址里写的是这些 key：#/account/device */
export const ACCOUNT_TABS = ["security", "profile", "glasses", "device", "data"] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];

/** 地址第二段对应的菜单项。没写或认不出就是第一项 */
export function accountTab(segment: string | undefined): AccountTab {
  return ACCOUNT_TABS.find((t) => t === segment) ?? ACCOUNT_TABS[0];
}

export function navigate(to: string): void {
  const hash = to.startsWith("#") ? to : `#${to}`;
  if (location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    location.hash = hash;
  }
}

export function onRoute(fn: (route: Route) => void): () => void {
  const handler = () => fn(parseHash(location.hash));
  window.addEventListener("hashchange", handler);
  handler();
  return () => window.removeEventListener("hashchange", handler);
}

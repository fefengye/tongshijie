import { describe, expect, it } from "vitest";
import { ACCOUNT_TABS, accountTab, entryRedirect, safeNext } from "./router";

describe("打开一个地址时要不要先改去别处", () => {
  it("没登录：根地址、首页、登录页和注册页不用去登录", () => {
    expect(entryRedirect("/", {}, false)).toBeNull();
    expect(entryRedirect("/home", {}, false)).toBeNull();
    expect(entryRedirect("/login", { next: "/play/tiger-cage" }, false)).toBeNull();
    expect(entryRedirect("/register", {}, false)).toBeNull();
  });

  it("没登录：别的页面先去登录，登录后回到原来要去的页面", () => {
    expect(entryRedirect("/play/trace-lines", {}, false)).toEqual({ path: "/login", query: { next: "/play/trace-lines" } });
    expect(entryRedirect("/account/device", {}, false)).toEqual({ path: "/login", query: { next: "/account/device" } });
    expect(entryRedirect("/guide", {}, false)).toEqual({ path: "/login", query: { next: "/guide" } });
  });

  it("已登录：打开登录页和注册页就回大厅，或者 next 指定的页面", () => {
    expect(entryRedirect("/login", {}, true)).toEqual({ path: "/" });
    expect(entryRedirect("/register", { next: "/account" }, true)).toEqual({ path: "/account" });
  });

  it("next 只认站内的路径，不能把人带去别的网站", () => {
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });

  it("旧地址直达「我的」里的本机设置", () => {
    expect(entryRedirect("/settings", {}, true)).toEqual({ path: "/account/device" });
    expect(entryRedirect("/account", { go: "device" }, true)).toEqual({ path: "/account/device" });
    expect(entryRedirect("/account", {}, true)).toBeNull();
  });
});

describe("「我的」页地址的第二段是哪一项", () => {
  it("五项都认得", () => {
    for (const key of ACCOUNT_TABS) expect(accountTab(key)).toBe(key);
  });

  it("没写或认不出就是第一项", () => {
    expect(accountTab(undefined)).toBe("security");
    expect(accountTab("settings")).toBe("security");
  });
});

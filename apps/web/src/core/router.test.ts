import { describe, expect, it } from "vitest";
import { ACCOUNT_TABS, accountTab, loginRedirect, parseHash } from "./router";

describe("「我的」页地址的第二段是哪一项", () => {
  it("五项都认得", () => {
    for (const key of ACCOUNT_TABS) expect(accountTab(key)).toBe(key);
  });

  it("没写或认不出就是第一项", () => {
    expect(accountTab(undefined)).toBe("security");
    expect(accountTab("settings")).toBe("security");
  });
});

describe("没登录时要不要先去登录", () => {
  it("直接打开根地址不用去登录：没登录的人看到的是首页", () => {
    expect(loginRedirect(parseHash(""))).toBeNull();
    expect(loginRedirect(parseHash("#/"))).toBeNull();
  });

  it("首页、登录页和注册页本来就是公开的", () => {
    expect(loginRedirect(parseHash("#/home"))).toBeNull();
    expect(loginRedirect(parseHash("#/login?next=%2Fplay%2Ftiger-cage"))).toBeNull();
    expect(loginRedirect(parseHash("#/register"))).toBeNull();
  });

  it("别的页面先去登录，登录后回到原来要去的页面", () => {
    expect(loginRedirect(parseHash("#/play/trace-lines"))).toBe("#/login?next=%2Fplay%2Ftrace-lines");
    expect(loginRedirect(parseHash("#/account?go=device"))).toBe("#/login?next=%2Faccount");
    // 第二段是「我的」里的哪一项，登录后要原样回去
    expect(loginRedirect(parseHash("#/account/device"))).toBe("#/login?next=%2Faccount%2Fdevice");
    expect(loginRedirect(parseHash("#/guide"))).toBe("#/login?next=%2Fguide");
  });
});

import { describe, expect, it } from "vitest";
import { loginRedirect, parseHash } from "./router";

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
    expect(loginRedirect(parseHash("#/guide"))).toBe("#/login?next=%2Fguide");
  });
});

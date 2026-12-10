import { describe, expect, it } from "vitest";
import { altTo, nextOf } from "./next";

describe("登录页地址里的 next", () => {
  it("带着 next 就回那个页面，没有就回大厅；同名出现多次时取第一个", () => {
    expect(nextOf({ next: "/plan" })).toBe("/plan");
    expect(nextOf({})).toBe("/");
    expect(nextOf({ next: ["/records", "/plan"] })).toBe("/records");
  });

  it("站外的地址不认", () => {
    expect(nextOf({ next: "https://evil.example/" })).toBe("/");
    expect(nextOf({ next: "//evil.example/" })).toBe("/");
  });
});

describe("登录页和注册页互相跳的地址", () => {
  it("要回去的页面就是大厅时不带 next", () => {
    expect(altTo("/register", "/")).toBe("/register");
  });

  it("要回去别的页面时带上 next，从另一页登录（注册）完还能回到原来要去的页面", () => {
    expect(altTo("/login", "/plan")).toEqual({ path: "/login", query: { next: "/plan" } });
  });
});

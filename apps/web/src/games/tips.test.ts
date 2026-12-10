import { describe, expect, it } from "vitest";
import { isFocusSide, sideName } from "./tips";

// 这一条决定提示和结算里说的是「往外推」还是「维持即可」，说反了会把人往错的方向练
describe("哪一侧是重点", () => {
  it("外隐斜的重点是集合，内隐斜的重点是散开", () => {
    expect(isFocusSide("converge", "exo")).toBe(true);
    expect(isFocusSide("diverge", "exo")).toBe(false);
    expect(isFocusSide("diverge", "eso")).toBe(true);
    expect(isFocusSide("converge", "eso")).toBe(false);
  });

  it("还没确定隐斜类型时两边都算", () => {
    expect(isFocusSide("converge", "unset")).toBe(true);
    expect(isFocusSide("diverge", "unset")).toBe(true);
  });

  it("方向的名字", () => {
    expect(sideName("converge")).toBe("集合");
    expect(sideName("diverge")).toBe("散开");
  });
});

import { describe, expect, it } from "vitest";
import { isFocusSide, loadTip, sideName } from "./tips";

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

// 这一句会告诉人要不要加集合负荷：内隐斜加了是朝相反的方向练
describe("带集合负荷的游戏的开始前提示", () => {
  it("外隐斜和还没确定的人可以加，内隐斜只说照常玩", () => {
    const tip = loadTip("接方块");
    expect(tip.exo).toContain("加一点集合负荷");
    expect(tip.exo).toContain("接方块");
    expect(tip.unset).toContain("先保持不加");
    expect(tip.eso).toBe("不加集合负荷，照常玩就好。");
  });
});

import { describe, expect, it } from "vitest";
import { GAMES } from "./registry";

describe("登记表里的游戏", () => {
  it("地址和名字都不重复", () => {
    const ids = GAMES.map((g) => g.id);
    const names = GAMES.map((g) => g.name);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it("每个游戏都标了难度；双眼融合的写了练哪一侧，别的类别不写", () => {
    for (const g of GAMES) {
      expect(["beginner", "intermediate", "advanced"], g.id).toContain(g.difficulty);
      if (g.category === "fusion") expect(["converge", "diverge", "mixed"], g.id).toContain(g.side);
      else expect(g.side, g.id).toBeUndefined();
    }
  });
});

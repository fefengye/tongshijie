import { describe, expect, it } from "vitest";
import { byDifficulty, catalog, matches, searchText, subLine, type Card } from "./catalog";

const game = (over: Partial<Card> = {}): Card => ({ category: "simultaneous", name: "轨迹追踪", en: "Trace Lines", blurb: "沿着轨道描线", difficulty: "beginner", ...over });

/** 每一类里各有哪几段、段里是哪些游戏。不分小节的类别那一段没有名字 */
const outline = (list: ReturnType<typeof catalog>) => list.map((s) => [s.name, s.subs.map((p) => [p.name, p.games.map((g) => g.name)])]);

const fusion: Card[] = [
  game({ category: "fusion", name: "手动散开", difficulty: "advanced", side: "diverge" }),
  game({ category: "fusion", name: "集合保持", difficulty: "beginner", side: "converge" }),
  game({ category: "fusion", name: "手动集合", difficulty: "intermediate", side: "converge" }),
  game({ category: "fusion", name: "散开保持", difficulty: "intermediate", side: "diverge" }),
  game({ category: "fusion", name: "拉近推远", difficulty: "advanced", side: "mixed" }),
];

describe("挑游戏的筛选和搜索", () => {
  it("搜的是名字、英文名和说明，不分大小写", () => {
    expect(searchText(game())).toBe("轨迹追踪 trace lines 沿着轨道描线");
    expect(matches(game(), "all", "描线")).toBe(true);
    expect(matches(game(), "all", "  TRACE ")).toBe(true);
    expect(matches(game(), "all", "老虎")).toBe(false);
    expect(matches(game(), "all", "   ")).toBe(true);
  });

  it("选了类别只留这一类的", () => {
    expect(matches(game(), "simultaneous", "")).toBe(true);
    expect(matches(game(), "fusion", "")).toBe(false);
    expect(matches(game({ category: "fusion" }), "fusion", "")).toBe(true);
    expect(matches(game(), "all", "")).toBe(true);
  });

  it("选了类别以后关键词还要再筛一遍", () => {
    expect(matches(game(), "simultaneous", "描线")).toBe(true);
    expect(matches(game(), "simultaneous", "老虎")).toBe(false);
    expect(matches(game(), "fusion", "描线")).toBe(false);
  });
});

describe("难度和类别的排法", () => {
  it("入门在前、高阶在后，难度相同的保持原来的顺序", () => {
    const games = [game({ name: "甲", difficulty: "advanced" }), game({ name: "乙", difficulty: "intermediate" }), game({ name: "丙", difficulty: "advanced" }), game({ name: "丁", difficulty: "intermediate" })];
    expect(byDifficulty(games).map((g) => g.name)).toEqual(["乙", "丁", "甲", "丙"]);
    // 不动传进来的那一份
    expect(games.map((g) => g.name)).toEqual(["甲", "乙", "丙", "丁"]);
  });

  it("顺序照三个类别，每类里只有这一类自己的游戏，入门的在前", () => {
    const games = [game({ category: "stereo", name: "挑出近球" }), game({ name: "老虎", difficulty: "advanced" }), game(), game({ category: "fusion", name: "集合保持", side: "converge" })];
    expect(outline(catalog(games, "all", "", "unset"))).toEqual([
      ["同时视", [["", ["轨迹追踪", "老虎"]]]],
      ["双眼融合", [["集合", ["集合保持"]]]],
      ["立体视", [["", ["挑出近球"]]]],
    ]);
  });

  it("选了某一类，另外两类没有内容就不出现；都没有时是空的", () => {
    const games = [game(), ...fusion, game({ category: "stereo", name: "挑出近球", blurb: "把浮在前的点出来" })];
    const ids = (cat: Parameters<typeof catalog>[1], query = "") => catalog(games, cat, query, "unset").map((s) => [s.id, s.subs.reduce((n, p) => n + p.games.length, 0)]);
    expect(ids("fusion")).toEqual([["fusion", 5]]);
    expect(ids("all", "集合")).toEqual([["fusion", 2]]);
    expect(ids("all", "点")).toEqual([["stereo", 1]]);
    expect(catalog(games, "stereo", "描线", "unset")).toEqual([]);
  });
});

describe("双眼融合的三个小节", () => {
  it("外隐斜：集合排第一，综合在中间，散开在最后", () => {
    expect(outline(catalog(fusion, "all", "", "exo"))).toEqual([
      ["双眼融合", [["集合", ["集合保持", "手动集合"]], ["综合", ["拉近推远"]], ["散开", ["散开保持", "手动散开"]]]],
    ]);
  });

  it("内隐斜反过来：散开排第一", () => {
    expect(outline(catalog(fusion, "all", "", "eso"))).toEqual([
      ["双眼融合", [["散开", ["散开保持", "手动散开"]], ["综合", ["拉近推远"]], ["集合", ["集合保持", "手动集合"]]]],
    ]);
  });

  it("还没确定隐斜类型：集合、散开、综合", () => {
    expect(outline(catalog(fusion, "all", "", "unset"))).toEqual([
      ["双眼融合", [["集合", ["集合保持", "手动集合"]], ["散开", ["散开保持", "手动散开"]], ["综合", ["拉近推远"]]]],
    ]);
  });

  it("搜出来只剩一个游戏时，只出它在的那一小节", () => {
    expect(outline(catalog(fusion, "all", "手动散开", "exo"))).toEqual([["双眼融合", [["散开", ["手动散开"]]]]]);
  });

  it("没写练哪一侧的算综合；不是双眼融合的游戏写了也不分小节", () => {
    const games = [game({ category: "fusion", name: "圆环", side: undefined }), game({ category: "fusion", name: "新游戏" }), game({ name: "老虎", side: "converge" })];
    expect(outline(catalog(games, "all", "", "exo"))).toEqual([
      ["同时视", [["", ["老虎"]]]],
      ["双眼融合", [["综合", ["圆环", "新游戏"]]]],
    ]);
  });
});

describe("小节下面的一句话", () => {
  const tail = (sub: "converge" | "diverge" | "mixed", phoria: "exo" | "eso" | "unset") => subLine(sub, phoria).split("。")[1];

  it("外隐斜的重点在集合，内隐斜的重点在散开", () => {
    expect(tail("converge", "exo")).toBe("外隐斜以这一侧为重点");
    expect(tail("diverge", "exo")).toBe("外隐斜在这一侧维持就行");
    expect(tail("diverge", "eso")).toBe("内隐斜以这一侧为重点");
    expect(tail("converge", "eso")).toBe("内隐斜在这一侧维持就行");
  });

  it("综合和还没确定的人不分重点，只说练什么", () => {
    for (const phoria of ["exo", "eso", "unset"] as const) expect(tail("mixed", phoria)).toBeUndefined();
    expect(tail("converge", "unset")).toBeUndefined();
    expect(tail("diverge", "unset")).toBeUndefined();
  });

  it("排出来的小节带着这句话", () => {
    const subs = catalog(fusion, "all", "", "exo")[0].subs;
    expect(subs.map((p) => p.line.split("。")[1])).toEqual(["外隐斜以这一侧为重点", undefined, "外隐斜在这一侧维持就行"]);
  });
});

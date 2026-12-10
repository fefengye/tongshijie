import { describe, expect, it } from "vitest";
import { group, matches, searchText, type Card } from "./filter";

const game = (over: Partial<Card> = {}): Card => ({ category: "simultaneous", name: "轨迹追踪", en: "Trace Lines", blurb: "沿着轨道描线", ...over });

describe("大厅的筛选", () => {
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

  it("分好组以后每一类里只有这一类自己的游戏，顺序照三个类别", () => {
    const games = [game({ category: "stereo", name: "挑出近球" }), game(), game({ category: "fusion", name: "集合保持" })];
    const names = (list: ReturnType<typeof group>) => list.map((s) => [s.id, s.name, s.games.map((g) => g.name)]);
    expect(names(group(games, "all", ""))).toEqual([
      ["simultaneous", "同时视", ["轨迹追踪"]],
      ["fusion", "双眼融合", ["集合保持"]],
      ["stereo", "立体视", ["挑出近球"]],
    ]);
  });

  it("选了某一类，另外两类没有内容就不出现；都没有时是空的", () => {
    const games = [game(), game({ category: "fusion", name: "集合保持" }), game({ category: "stereo", name: "挑出近球", blurb: "把浮在前的点出来" })];
    const ids = (cat: Parameters<typeof group>[1], query = "") => group(games, cat, query).map((s) => [s.id, s.games.length]);
    expect(ids("fusion")).toEqual([["fusion", 1]]);
    expect(ids("all", "集合")).toEqual([["fusion", 1]]);
    expect(ids("all", "点")).toEqual([["stereo", 1]]);
    expect(group(games, "stereo", "描线")).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { focusChartOf } from "./focus";

describe("训练记录的第一张图", () => {
  it("外隐斜看集合，内隐斜看散开", () => {
    expect(focusChartOf("exo")).toMatchObject({ title: "集合保持", series: [{ gameId: "hold-converge" }, { gameId: "manual-converge" }] });
    expect(focusChartOf("eso")).toMatchObject({ title: "散开保持", series: [{ gameId: "hold-diverge" }, { gameId: "manual-diverge" }] });
  });

  it("还没确定隐斜类型时两个方向各一条线", () => {
    expect(focusChartOf("unset")).toMatchObject({ title: "融像保持", series: [{ gameId: "hold-converge" }, { gameId: "hold-diverge" }] });
  });
});

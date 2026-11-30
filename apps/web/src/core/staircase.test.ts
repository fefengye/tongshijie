import { describe, expect, it } from "vitest";
import { Rng } from "./rng";
import { Staircase } from "./staircase";

/** 模拟一位阈值在 limit 的观察者：视差越大越容易看到（心理物理曲线）+ 25% 的猜测底 */
function simulate(limit: number, trials: number): Staircase {
  const s = new Staircase(limit * 0.7, 20, 2400);
  const rng = new Rng(11);
  for (let i = 0; i < trials; i++) {
    const seen = 1 / (1 + Math.exp((limit - s.value) / (limit * 0.6)));
    if (rng.next() < 0.25 + 0.75 * seen) s.correct();
    else s.wrong();
  }
  return s;
}

describe("阶梯", () => {
  it("连对两次才降档（变难），错一次就升档（变容易）", () => {
    const s = new Staircase(100, 20, 2400);
    expect(s.correct()).toBe("same");
    expect(s.value).toBe(100);
    expect(s.correct()).toBe("down");
    expect(s.value).toBeCloseTo(65);
    expect(s.wrong()).toBe("up");
    expect(s.value).toBeCloseTo(91);
  });

  it("前两次转向用大步逼近，之后改小步", () => {
    const s = new Staircase(100, 20, 2400);
    s.correct();
    s.correct(); // 大步降到 65
    s.wrong(); // 第一次转向：大步升到 91
    expect(s.value).toBeCloseTo(91);
    s.correct();
    s.correct(); // 第二次转向：小步降到 72.8
    expect(s.value).toBeCloseTo(72.8);
    s.wrong(); // 之后都是小步
    expect(s.value).toBeCloseTo(91);
    s.correct();
    s.correct();
    expect(s.value).toBeCloseTo(72.8);
  });

  it("不会越过上下限，到上限时可以查出来", () => {
    const s = new Staircase(21, 20, 2400);
    s.correct();
    s.correct();
    expect(s.value).toBe(20);
    const t = new Staircase(2300, 20, 2400);
    t.wrong();
    expect(t.value).toBe(2400);
    expect(t.atMax).toBe(true);
  });

  it("看不到时一路升到上限（游戏据此提前结束，提示先去练融合）", () => {
    const s = new Staircase(600, 20, 2400);
    for (let i = 0; i < 8; i++) s.wrong();
    expect(s.value).toBe(2400);
  });

  it("收敛到观察者的真实阈值附近", () => {
    for (const limit of [40, 100, 400, 1500]) {
      const s = simulate(limit, 120);
      expect(s.threshold).toBeGreaterThan(limit * 0.9);
      expect(s.threshold).toBeLessThan(limit * 1.7);
    }
  });

  it("转向点不够多时直接报告当前值", () => {
    const s = new Staircase(300, 20, 2400);
    s.correct();
    s.correct();
    expect(s.threshold).toBeCloseTo(195);
  });
});

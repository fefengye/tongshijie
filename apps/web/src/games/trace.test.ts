import { describe, expect, it } from "vitest";
import { Rng } from "../core/rng";
import { TraceGame } from "./trace";
import type { GameWorld } from "./types";

/** 答一道题：先看 20 秒，再依次试 A、B、C，返回答对时加的分 */
function scoreOfSlowAnswer(): number {
  const shell = { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {} };
  const game = new TraceGame({ shell, rng: new Rng(7), w: 800, h: 500 } as unknown as GameWorld);
  game.onResize(800, 500);
  for (let i = 0; i < 40; i++) game.update(0.5);
  for (const key of ["A", "B", "C"]) {
    const before = shell.score;
    // 答错以后要等答案展示完，这一题才会重新发牌
    game.update(2);
    game.onKey(key);
    if (shell.score > before) return shell.score - before;
  }
  throw new Error("没有找到正确答案");
}

describe("轨迹追踪的计分", () => {
  it("看了 20 秒才答对，只加基础的 10 分，不再加速度加分", () => {
    expect(scoreOfSlowAnswer()).toBe(10);
  });
});

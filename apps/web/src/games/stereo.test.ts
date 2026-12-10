import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import { hiddenE } from "./rdsGame";
import { nearBalls, ringDepth } from "./stereo";
import { stubDom } from "./stubDom";
import type { GameDef, GameWorld } from "./types";

afterEach(() => vi.unstubAllGlobals());

/** 开 12 场，记下每场第一题的答案（field 是游戏里存答案的那个字段） */
function firstAnswers(def: GameDef, field: string): unknown[] {
  const seen: unknown[] = [];
  for (let i = 0; i < 12; i++) {
    stubDom();
    const world = {
      shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, finish() {}, controls: { append() {} } },
      rng: new Rng(i + 1),
      w: 1000,
      h: 600,
      options: {},
      geometry: defaultGeometry(),
      eyes: { clear() {}, painter: () => ({ add() {}, flush() {} }) },
    };
    const game = def.create(world as unknown as GameWorld);
    // 外壳建好游戏以后先按画面大小摆一次，倒计时的时候就开始画
    game.onResize?.(1000, 600);
    game.render?.();
    seen.push((game as unknown as Record<string, unknown>)[field]);
    vi.unstubAllGlobals();
  }
  return seen;
}

describe("立体视游戏的第一题", () => {
  // 出题要是留在父类的构造函数里，答案会被子类带初值的字段盖掉，第一题就永远是同一个
  it("每场的第一题是随机的：E 的开口、圆环的前后、最近的球都不是每次都一样", () => {
    const cases = [
      [hiddenE, "dir"],
      [ringDepth, "sign"],
      [nearBalls, "near"],
    ] as const;
    for (const [def, field] of cases) {
      expect(new Set(firstAnswers(def, field)).size, def.id).toBeGreaterThan(1);
    }
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { Rng } from "../core/rng";
import { SameDepth } from "./sameDepth";
import { stubDom } from "./stubDom";
import type { GameWorld } from "./types";

interface Pt {
  x: number;
  y: number;
}

interface Inner {
  same: number;
  depths: number[];
  box: { x: number; y: number };
  pic: { r: number; left: Pt[]; right: Pt[]; spot(i: number): { x: number; y: number; d: number } };
}

afterEach(() => vi.unstubAllGlobals());

function make() {
  stubDom();
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, finish() {}, controls: { append() {} } },
    rng: new Rng(3),
    w: 1000,
    h: 600,
    options: {},
    // 每厘米 75 像素：开始时的 800″ 合 14.5 像素，圆盘错开以后彼此不重叠
    geometry: { pxPerCm: 75, distanceCm: 50 },
  };
  const game = new SameDepth(world as unknown as GameWorld);
  game.update(0);
  return { game, inner: game as unknown as Inner };
}

describe("同层圆点", () => {
  // 这一条写反了，"更近"的那几个就会显得更远
  it("每个圆盘里的点，左眼那一份都在右眼那一份的右边，错开的正是它比目标近的量；同深的那一个不错开", () => {
    const { inner } = make();
    const r = inner.pic.r;
    const discs = [inner.pic.spot(-1), ...[0, 1, 2, 3].map((i) => inner.pic.spot(i))];
    const rightAt = new Map<number, number[]>();
    for (const p of inner.pic.right) rightAt.set(p.y, [...(rightAt.get(p.y) ?? []), p.x]);
    const counts = discs.map(() => 0);
    for (const p of inner.pic.left) {
      // 这个点属于哪个圆盘：把它换回「单眼中心」的位置再找
      const i = discs.findIndex((c) => (p.x - c.d / 2 - c.x) ** 2 + (p.y - c.y) ** 2 <= r * r);
      expect(i).toBeGreaterThanOrEqual(0);
      counts[i]++;
      // 同一个点在右眼那一份里，往左错开 d
      expect((rightAt.get(p.y) ?? []).some((x) => Math.abs(x - (p.x - discs[i].d)) < 1e-6)).toBe(true);
    }
    // 五个圆盘里都有足够多的点
    expect(counts.every((n) => n > 20)).toBe(true);
    expect(inner.depths[inner.same]).toBe(0);
    // 另外三个各不相同
    expect(new Set(inner.depths).size).toBe(4);
    expect(inner.depths.filter((d) => d !== 0).some((d) => d > 0)).toBe(true);
    expect(inner.depths.filter((d) => d !== 0).some((d) => d < 0)).toBe(true);
  });

  it("按数字、点候选圆点都算作答；点在目标上或者点在空白处不算", () => {
    const { game, inner } = make();
    const centre = (i: number) => [inner.box.x + inner.pic.spot(i).x, inner.box.y + inner.pic.spot(i).y] as const;
    // 点在目标上：不算
    game.onPointer(...centre(-1));
    expect(game.metrics()).toMatchObject({ trials: 0 });
    // 点在空白处：不算
    game.onPointer(inner.box.x + 2, inner.box.y + 2);
    expect(game.metrics()).toMatchObject({ trials: 0 });
    // 按对的数字
    game.onKey(String(inner.same + 1));
    expect(game.metrics()).toMatchObject({ correct: 1, trials: 1 });
    game.update(3);
    // 点一个不对的候选
    const wrong = (inner.same + 1) % 4;
    game.onPointer(...centre(wrong));
    expect(game.metrics()).toMatchObject({ correct: 1, trials: 2 });
    game.update(3);
    // 点对的候选
    game.onPointer(...centre(inner.same));
    expect(game.metrics()).toMatchObject({ correct: 2, trials: 3 });
  });

  it("答对两次深浅差别变小，答错变大", () => {
    const { game, inner } = make();
    // 四个深度是打乱以后发下去的，取最小的正数：它是「近一点」的那个
    const near = () => Math.min(...inner.depths.filter((d) => d > 0));
    const start = near();
    game.onKey(String(inner.same + 1));
    game.update(3);
    game.onKey(String(inner.same + 1));
    game.update(3);
    const smaller = near();
    expect(smaller).toBeLessThan(start);
    game.onKey(String(((inner.same + 1) % 4) + 1));
    game.update(3);
    expect(near()).toBeGreaterThan(smaller);
  });
});

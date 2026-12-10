import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import { directionName, type Direction } from "../core/rds";
import { arrowMask, arrowTip, DotFuse } from "./dotFuse";
import { stubDom } from "./stubDom";
import type { Side } from "./tips";
import type { GameWorld } from "./types";

interface Inner {
  dir: Direction;
  level: number;
  left: Array<{ x: number }>;
  right: Array<{ x: number }>;
  basePx(): number;
}

afterEach(() => vi.unstubAllGlobals());

function make(side: Side): { game: DotFuse; inner: Inner } {
  stubDom();
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, controls: { append() {} } },
    rng: new Rng(7),
    w: 1000,
    h: 600,
    options: {},
    geometry: defaultGeometry(),
    weakEye: null,
    phoria: "unset",
  };
  const game = new DotFuse(world as unknown as GameWorld, side);
  return { game, inner: game as unknown as Inner };
}

const KEYS: ReadonlyArray<[string, Direction]> = [
  ["ArrowRight", 0],
  ["ArrowDown", 1],
  ["ArrowLeft", 2],
  ["ArrowUp", 3],
];
const mean = (xs: number[]): number => xs.reduce((sum, v) => sum + v, 0) / xs.length;

describe("集合点阵、散开点阵", () => {
  it("箭头的尖指向该指的那一边，尖和尾都在箭头里，尖再往前一点就出去了", () => {
    const [cx, cy, len] = [200, 100, 100];
    const tips = ([0, 1, 2, 3] as const).map((dir) => arrowTip(cx, cy, len, dir));
    // 右、下、左、上（画面里 y 往下是大）
    expect(tips[0][0]).toBeGreaterThan(cx + 40);
    expect(tips[1][1]).toBeGreaterThan(cy + 40);
    expect(tips[2][0]).toBeLessThan(cx - 40);
    expect(tips[3][1]).toBeLessThan(cy - 40);
    expect([0, 1, 2, 3].map((d) => directionName(d as Direction))).toEqual(["右", "下", "左", "上"]);
    for (const dir of [0, 1, 2, 3] as const) {
      const mask = arrowMask(cx, cy, len, dir);
      const [tx, ty] = tips[dir];
      expect(mask(tx, ty)).toBe(true);
      // 尾巴
      const [bx, by] = arrowTip(cx, cy, -len * 0.9, dir);
      expect(mask(bx, by)).toBe(true);
      // 尖再往前 6 像素
      const [ox, oy] = arrowTip(cx, cy, len + 12, dir);
      expect(mask(ox, oy)).toBe(false);
      // 离箭头远的地方没有点属于箭头
      expect(mask(cx + 90, cy - 90)).toBe(false);
    }
  });

  // 这两条写反了，两幅点阵就要朝相反的方向才叠得起来
  it("集合点阵：左眼那幅在右眼那幅的右边（交叉视差，要向内对眼才叠得上）", () => {
    const { inner } = make("converge");
    expect(inner.basePx()).toBeGreaterThan(0);
    expect(mean(inner.left.map((d) => d.x)) - mean(inner.right.map((d) => d.x))).toBeGreaterThan(0);
  });

  it("散开点阵：左眼那幅在右眼那幅的左边（非交叉视差，要向外放松才叠得上）", () => {
    const { inner } = make("diverge");
    expect(inner.basePx()).toBeLessThan(0);
    expect(mean(inner.left.map((d) => d.x)) - mean(inner.right.map((d) => d.x))).toBeLessThan(0);
  });

  it("答对两次加 2Δ，答错一次退 2Δ，最小 4Δ、集合最大 24Δ", () => {
    const { game, inner } = make("converge");
    expect(inner.level).toBe(4);
    const answer = (ok: boolean) => {
      game.onKey(KEYS[ok ? inner.dir : ((inner.dir + 1) % 4)][0]);
      // 答完停一下才出下一题
      game.update(2);
    };
    answer(true);
    expect(inner.level).toBe(4);
    answer(true);
    expect(inner.level).toBe(6);
    answer(true);
    answer(true);
    expect(inner.level).toBe(8);
    // 记的是真的认出来过的量：4Δ 和 6Δ 上认出来了，8Δ 还没答过
    expect(game.metrics()).toMatchObject({ peak: 6, correct: 4 });
    answer(true);
    expect(game.metrics().peak).toBe(8);
    answer(false);
    expect(inner.level).toBe(6);
    answer(false);
    answer(false);
    answer(false);
    expect(inner.level).toBe(4);
    expect(game.metrics()).toMatchObject({ peak: 8, wrong: 4 });
    inner.level = 24;
    answer(true);
    answer(true);
    expect(inner.level).toBe(24);
    expect(game.metrics().peak).toBe(24);
  });

  it("答错以后那一会儿再按没有用；散开最大到 16Δ", () => {
    const { game, inner } = make("diverge");
    inner.level = 16;
    game.onKey(KEYS[inner.dir][0]);
    game.update(0.1);
    game.onKey(KEYS[inner.dir][0]);
    expect(game.metrics()).toMatchObject({ correct: 1, peak: 16 });
    game.update(2);
    game.onKey(KEYS[inner.dir][0]);
    game.update(2);
    expect(inner.level).toBe(16);
  });
});

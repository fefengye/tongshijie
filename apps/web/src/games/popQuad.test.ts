import { afterEach, describe, expect, it, vi } from "vitest";
import { Rng } from "../core/rng";
import { PopQuad } from "./popQuad";
import { stubDom } from "./stubDom";
import type { GameWorld } from "./types";

interface Pt {
  x: number;
  y: number;
}

interface Inner {
  quad: number;
  left: Pt[];
  right: Pt[];
  box: { w: number; h: number; x: number; y: number };
}

afterEach(() => vi.unstubAllGlobals());

/** 每平方厘米的像素数取得很大：视差换成像素以后有几十像素，采样的误差盖不住它 */
function make() {
  stubDom();
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, finish() {}, controls: { append() {} } },
    rng: new Rng(5),
    w: 1000,
    h: 600,
    options: {},
    geometry: { pxPerCm: 300, distanceCm: 50 },
  };
  const game = new PopQuad(world as unknown as GameWorld);
  game.update(0);
  const inner = game as unknown as Inner;
  /** 让第 q 块浮起来，点重新生成 */
  const setQuad = (q: number) => {
    inner.quad = q;
    game.onResize();
  };
  /** 这一帧里，浮起来的那块所在的那半边（上或下） */
  const rows = (q: number) => (list: Pt[]) => list.filter((p) => (q < 2 ? p.y < inner.box.h / 2 : p.y >= inner.box.h / 2));
  return { game, inner, setQuad, rows };
}

describe("四格找凸", () => {
  // 这一条写反了，浮起来的那块就凹到后面去了
  it("浮起来的那块用交叉视差：左眼那一份比右眼那一份更靠右（要向内对眼才叠得上），四块都是", () => {
    const { inner, setQuad, rows } = make();
    for (let q = 0; q < 4; q++) {
      setQuad(q);
      const fw = inner.box.w;
      if (q % 2 === 0) {
        // 左边的块：右眼那一份被推出画面左边，左眼那一份不会
        expect(rows(q)(inner.right).filter((p) => p.x < -0.5).length, `第 ${q} 块，右眼`).toBeGreaterThan(5);
        expect(rows(q)(inner.left).filter((p) => p.x < -0.5).length, `第 ${q} 块，左眼`).toBe(0);
      } else {
        expect(rows(q)(inner.left).filter((p) => p.x > fw + 0.5).length, `第 ${q} 块，左眼`).toBeGreaterThan(5);
        expect(rows(q)(inner.right).filter((p) => p.x > fw + 0.5).length, `第 ${q} 块，右眼`).toBe(0);
      }
    }
  });

  it("没浮起来的那几块两眼一模一样：没有单眼线索", () => {
    const { inner, setQuad, rows } = make();
    setQuad(3);
    const twins = new Set(rows(0)(inner.left).map((p) => `${p.x},${p.y}`));
    const other = rows(0)(inner.right);
    expect(other.length).toBeGreaterThan(100);
    for (const p of other) expect(twins.has(`${p.x},${p.y}`)).toBe(true);
  });

  it("点每隔 0.12 秒全部换一批：换之前是同一批", () => {
    const { game, inner } = make();
    const before = inner.left;
    game.update(0.05);
    game.update(0.05);
    expect(inner.left).toBe(before);
    game.update(0.05);
    expect(inner.left).not.toBe(before);
  });

  it("按数字或者点那一块都算作答；点在点阵外面不算", () => {
    const { game, inner } = make();
    inner.quad = 2;
    game.onKey("3");
    expect(game.metrics()).toMatchObject({ correct: 1, trials: 1 });
    game.update(3);
    const { x, y, w, h } = inner.box;
    // 点在浮起来那块的正中：算对；点在它旁边那块：算错
    game.onPointer(x + w * (0.25 + 0.5 * (inner.quad % 2)), y + h * (0.25 + 0.5 * Math.floor(inner.quad / 2)));
    expect(game.metrics()).toMatchObject({ correct: 2, trials: 2 });
    game.update(3);
    // 点在点阵外面：不算作答
    game.onPointer(x - 30, y + h / 2);
    expect(game.metrics()).toMatchObject({ correct: 2, trials: 2 });
    // 点在它旁边那一块：算错
    game.onPointer(x + w * (0.75 - 0.5 * (inner.quad % 2)), y + h * (0.25 + 0.5 * Math.floor(inner.quad / 2)));
    expect(game.metrics()).toMatchObject({ correct: 2, trials: 3 });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { demandToPx, defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import { insideShape, OddShape } from "./oddShape";
import { stubDom } from "./stubDom";
import type { GameWorld } from "./types";

interface Inner {
  odd: number;
  near: boolean;
  shapes: Array<{ depth: number; x: number; dots: unknown[] }>;
}

interface Added {
  eye: string;
  dx: number;
}

afterEach(() => vi.unstubAllGlobals());

function make(load = 0) {
  stubDom();
  const added: Added[] = [];
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, finish() {}, controls: { append() {} } },
    rng: new Rng(11),
    w: 1000,
    h: 600,
    options: { load },
    geometry: defaultGeometry(),
  };
  const game = new OddShape(world as unknown as GameWorld);
  // 第一题在第一次 update 或者 render 的时候才出
  game.update(0);
  const paint = () => {
    added.length = 0;
    (game as unknown as { paint(p: unknown, reveal: boolean): void }).paint({ add: (eye: string, dx: number) => void added.push({ eye, dx }) }, false);
  };
  paint();
  /** 第 i 个图形两只眼各挪了多少 */
  const offset = (i: number) => [added[2 * i].dx, added[2 * i + 1].dx] as const;
  return { game, inner: game as unknown as Inner, paint, offset };
}

describe("图形找异", () => {
  it("点在不在图形里：中心在，远处的角外不在，每种边数都一样", () => {
    for (let kind = 0; kind < 5; kind++) {
      expect(insideShape(kind, 0, 0)).toBe(true);
      expect(insideShape(kind, 0.95, 0.95)).toBe(false);
      expect(insideShape(kind, 0.3, 0.3)).toBe(true);
    }
  });

  // 这一条写反了，「更近」的那个就会凹到后面去
  it("更近的那个用交叉视差（左眼图层往右挪、右眼图层往左挪），更远的反过来；别的图形不带视差", () => {
    const t = make();
    const odd = t.inner.odd;
    const other = (odd + 1) % 5;
    t.inner.near = true;
    t.game.onResize();
    t.paint();
    let [oddLeft, oddRight] = t.offset(odd);
    expect(oddLeft).toBeGreaterThan(t.offset(other)[0]);
    expect(oddRight).toBeLessThan(t.offset(other)[1]);
    expect(oddLeft).toBeGreaterThan(0);
    t.inner.near = false;
    t.game.onResize();
    t.paint();
    [oddLeft, oddRight] = t.offset(odd);
    expect(oddLeft).toBeLessThan(t.offset(other)[0]);
    expect(oddRight).toBeGreaterThan(t.offset(other)[1]);
    expect(oddLeft).toBeLessThan(0);
  });

  it("加了集合负荷，所有图形整体带上负荷的视差，深浅不一样的那个在它前面或者后面", () => {
    const t = make(6);
    const odd = t.inner.odd;
    const other = (odd + 1) % 5;
    const base = demandToPx(6, defaultGeometry()) / 2;
    expect(t.offset(other)[0]).toBeCloseTo(base, 6);
    const delta = t.inner.shapes[odd].depth;
    expect(delta).not.toBe(0);
    expect(t.offset(odd)[0] - t.offset(other)[0]).toBeCloseTo(delta / 2, 6);
    expect(t.offset(odd)[1] - t.offset(other)[1]).toBeCloseTo(-delta / 2, 6);
  });

  it("五个图形排成一行，每个里面都有点；按对数字算答对，答完停一下才出下一题", () => {
    const t = make();
    const xs = t.inner.shapes.map((s) => s.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    for (const s of t.inner.shapes) expect(s.dots.length).toBeGreaterThan(20);
    t.game.onKey(String(t.inner.odd + 1));
    expect(t.game.metrics()).toMatchObject({ correct: 1, trials: 1 });
    // 停顿中间再按不算
    t.game.onKey(String(((t.inner.odd + 1) % 5) + 1));
    expect(t.game.metrics()).toMatchObject({ trials: 1 });
    t.game.update(3);
    t.game.onKey(String(((t.inner.odd + 1) % 5) + 1));
    expect(t.game.metrics()).toMatchObject({ correct: 1, trials: 2 });
  });
});

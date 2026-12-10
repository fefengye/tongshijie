import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import type { Eye } from "../core/settings";
import { BlocksGame, BOARD } from "./blocks";
import { stubDom } from "./stubDom";
import type { GameWorld } from "./types";

interface Inner {
  grid: number[][];
  piece: { size: number; cells: Array<[number, number]>; x: number; y: number } | null;
  placed: number;
  lines: number;
  pieceEye: Eye;
  lock(): void;
}

afterEach(() => vi.unstubAllGlobals());

function make(weakEye: Eye | null, seed = 7): { game: BlocksGame; inner: Inner } {
  stubDom();
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, controls: { append() {} } },
    rng: new Rng(seed),
    w: 800,
    h: 500,
    options: {},
    geometry: defaultGeometry(),
    weakEye,
  };
  const game = new BlocksGame(world as unknown as GameWorld);
  return { game, inner: game as unknown as Inner };
}

/** 跑 seconds 秒（每帧 50 毫秒） */
function run(game: BlocksGame, seconds: number): void {
  for (let i = 0; i < seconds * 20; i++) game.update(0.05);
}

describe("方块坠落", () => {
  it("不碰它也会自己往下落，落定以后变成那一摞", () => {
    const { game, inner } = make(null);
    const y = inner.piece?.y ?? NaN;
    run(game, 3);
    expect(inner.piece?.y ?? NaN).toBeGreaterThan(y);
    run(game, 15);
    expect(inner.placed).toBeGreaterThanOrEqual(1);
    expect(inner.grid.flat().filter(Boolean).length).toBe(4);
    run(game, 30);
    expect(inner.placed).toBeGreaterThanOrEqual(3);
  });

  it("左右移不出界，贴着墙也能转", () => {
    const { game, inner } = make("left");
    for (let i = 0; i < 30; i++) game.onKey("ArrowLeft");
    expect(Math.min(...inner.piece!.cells.map(([x]) => inner.piece!.x + x))).toBe(0);
    for (let i = 0; i < 30; i++) game.onKey("ArrowRight");
    expect(Math.max(...inner.piece!.cells.map(([x]) => inner.piece!.x + x))).toBe(BOARD.cols - 1);
    for (let i = 0; i < 8; i++) {
      game.onKey("ArrowUp");
      const xs = inner.piece!.cells.map(([x]) => inner.piece!.x + x);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThan(BOARD.cols);
    }
  });

  it("一行填满就消掉，上面的落下来", () => {
    const { game, inner } = make("left");
    inner.grid = Array.from({ length: BOARD.rows }, () => Array<number>(BOARD.cols).fill(0));
    inner.grid[BOARD.rows - 1] = [1, 1, 1, 0, 0, 1, 1, 1];
    inner.grid[BOARD.rows - 2] = [1, 0, 0, 0, 0, 0, 0, 1];
    inner.piece = { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], x: 3, y: BOARD.rows - 2 };
    inner.lock();
    expect(inner.lines).toBe(1);
    // 闪一下之后那一行才拿走
    game.update(0.1);
    expect(inner.grid[BOARD.rows - 1].every(Boolean)).toBe(true);
    game.update(0.4);
    expect(inner.grid[BOARD.rows - 1]).toEqual([1, 0, 0, 1, 1, 0, 0, 1]);
    expect(inner.grid.flat().filter(Boolean).length).toBe(4);
  });

  it("选了非主视眼，下落的方块一直交给它；没选时每 5 个方块换一只眼", () => {
    const fixed = make("right");
    run(fixed.game, 90);
    expect(fixed.inner.pieceEye).toBe("right");
    const { game, inner } = make(null, 11);
    expect(inner.pieceEye).toBe("left");
    const seen: Eye[] = [];
    for (let i = 0; i < 90 * 20; i++) {
      game.update(0.05);
      if (!seen.includes(inner.pieceEye)) seen.push(inner.pieceEye);
    }
    expect(seen).toEqual(["left", "right"]);
    expect(inner.pieceEye).toBe(inner.placed < 5 ? "left" : Math.floor(inner.placed / 5) % 2 === 0 ? "left" : "right");
  });
});

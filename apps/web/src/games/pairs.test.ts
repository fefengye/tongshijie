import { describe, expect, it } from "vitest";
import { defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import { PairGame } from "./pairs";
import type { GameWorld } from "./types";

interface CardLike {
  symbol: number;
  eye: string;
  mark: string;
}

interface Inner {
  cards: CardLike[];
  pick(card: CardLike): void;
}

function make(seed = 3): { game: PairGame; inner: Inner } {
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {} },
    rng: new Rng(seed),
    w: 800,
    h: 500,
    options: {},
    geometry: defaultGeometry(),
  };
  const game = new PairGame(world as unknown as GameWorld);
  return { game, inner: game as unknown as Inner };
}

/** 每一对的两张牌：按「左眼那张、右眼那张」配好，测试照着这个顺序翻 */
function pairsOf(cards: CardLike[]): Array<[CardLike, CardLike]> {
  const out: Array<[CardLike, CardLike]> = [];
  for (const left of cards.filter((c) => c.eye === "left")) {
    const right = cards.find((c) => c.eye === "right" && c.symbol === left.symbol);
    if (right) out.push([left, right]);
  }
  return out;
}

describe("配对翻牌", () => {
  it("一副 16 张、8 对，每一对一张给左眼看、一张给右眼看", () => {
    for (const seed of [1, 2, 3, 9]) {
      const { inner } = make(seed);
      expect(inner.cards).toHaveLength(16);
      expect(pairsOf(inner.cards)).toHaveLength(8);
      expect(new Set(inner.cards.map((c) => c.symbol)).size).toBe(8);
    }
  });

  it("翻到同一对就配上，一直翻开；翻错的两张过一会儿翻回去", () => {
    const { game, inner } = make();
    const [[a, b], [c]] = pairsOf(inner.cards);
    // 先翻开一对里的一张，再翻另一对里的一张：翻错
    inner.pick(a);
    inner.pick(c);
    expect(a.mark).toBe("up");
    // 翻错以后、翻回去以前，点别的牌没用
    inner.pick(b);
    expect(b.mark).toBe("down");
    game.update(1.2);
    expect(a.mark).toBe("down");
    expect(c.mark).toBe("down");
    inner.pick(a);
    inner.pick(b);
    expect(a.mark).toBe("done");
    expect(b.mark).toBe("done");
    expect(game.metrics()).toMatchObject({ pairs: 1, misses: 1 });
  });

  it("8 对全配上算一副，接着发下一副", () => {
    const { game, inner } = make();
    for (const [a, b] of pairsOf(inner.cards)) {
      inner.pick(a);
      inner.pick(b);
    }
    expect(game.metrics()).toMatchObject({ rounds: 1, pairs: 8 });
    game.update(1);
    expect(inner.cards).toHaveLength(16);
    expect(inner.cards.every((c) => c.mark === "down")).toBe(true);
    expect(game.metrics()).toMatchObject({ rounds: 1, pairs: 8 });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultGeometry } from "../core/optics";
import { Rng } from "../core/rng";
import type { Eye } from "../core/settings";
import { FlightGame, gapFor, speedFor } from "./flight";
import { stubDom } from "./stubDom";
import type { GameWorld } from "./types";

interface Inner {
  y: number;
  stage: string;
  pillars: Array<{ x: number; w: number; gapY: number; gap: number; counted: boolean }>;
  birdEye: Eye;
}

afterEach(() => vi.unstubAllGlobals());

function make(weakEye: Eye | null, seed = 5): { game: FlightGame; inner: Inner } {
  stubDom();
  const world = {
    shell: { score: 0, setHud() {}, toast() {}, note() {}, levelUp() {}, setHint() {}, controls: { append() {} } },
    rng: new Rng(seed),
    w: 800,
    h: 600,
    options: {},
    geometry: defaultGeometry(),
    weakEye,
  };
  const game = new FlightGame(world as unknown as GameWorld);
  return { game, inner: game as unknown as Inner };
}

/** 跑 seconds 秒（每帧 40 毫秒）。hover 为 true 时每帧都把小鸟放回最近的空隙正中 */
function run(game: FlightGame, inner: Inner, seconds: number, hover = false): void {
  for (let i = 0; i < seconds * 25; i++) {
    if (hover) {
      const next = inner.pillars.find((p) => !p.counted);
      if (next) inner.y = next.gapY;
    }
    game.update(0.04);
  }
}

describe("林间飞行", () => {
  it("点一下往上飞；不点就往下掉，掉到地上算撞到，然后重新出发", () => {
    const { game, inner } = make("right");
    const y0 = inner.y;
    game.onKey(" ");
    expect(inner.stage).toBe("fly");
    run(game, inner, 0.12);
    expect(inner.y).toBeLessThan(y0);
    run(game, inner, 4);
    expect(game.metrics()).toMatchObject({ crashes: 1, passed: 0 });
    expect(inner.stage).toBe("ready");
  });

  it("穿过一根石柱记一根，这一趟的最多根数记得住", () => {
    const { game, inner } = make("left");
    game.onPointer(0, 0, "down");
    run(game, inner, 12, true);
    const m = game.metrics();
    expect(m.passed).toBeGreaterThanOrEqual(4);
    expect(m.total).toBe(m.passed);
    expect(m.crashes).toBe(0);
  });

  it("穿过的越多空隙越窄、来得越快，到头就不变了", () => {
    expect(gapFor(0)).toBeCloseTo(0.3);
    expect(gapFor(5)).toBeCloseTo(0.26);
    expect(gapFor(40)).toBe(0.17);
    expect(speedFor(0)).toBe(190);
    expect(speedFor(10)).toBe(250);
    expect(speedFor(40)).toBe(330);
    for (let n = 0; n < 40; n++) {
      expect(gapFor(n + 1)).toBeLessThanOrEqual(gapFor(n));
      expect(speedFor(n + 1)).toBeGreaterThanOrEqual(speedFor(n));
    }
  });

  it("选了非主视眼，小鸟一直交给它；没选时一趟换一只眼", () => {
    const fixed = make("right");
    for (let i = 0; i < 3; i++) {
      fixed.game.onKey(" ");
      run(fixed.game, fixed.inner, 4);
    }
    expect(fixed.inner.birdEye).toBe("right");
    const { game, inner } = make(null);
    const seen: Eye[] = [inner.birdEye];
    for (let i = 0; i < 3; i++) {
      game.onKey(" ");
      run(game, inner, 4);
      if (seen[seen.length - 1] !== inner.birdEye) seen.push(inner.birdEye);
    }
    expect(seen).toEqual(["left", "right", "left", "right"]);
  });
});

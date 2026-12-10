import { afterEach, describe, expect, it, vi } from "vitest";
import { demandToPx, defaultGeometry, pxToDemand } from "../core/optics";
import type { PhoriaChoice } from "../core/phoria";
import { Rng } from "../core/rng";
import type { Eye } from "../core/settings";
import { AlignGame, ringParts } from "./align";
import { stubDom } from "./stubDom";
import type { Side } from "./tips";
import type { GameWorld } from "./types";

interface Inner {
  side: Side;
  ringEye: Eye;
  level: Record<Side, number>;
  peak: Record<Side, number>;
  slider: { value: string | number };
}

interface Added {
  eye: string;
  dx: number;
  fn: (ctx: unknown) => void;
}

interface Harness {
  game: AlignGame;
  inner: Inner;
  toasts: string[];
  added: Added[];
  shell: { isHeld: boolean };
}

afterEach(() => vi.unstubAllGlobals());

function make(phoria: PhoriaChoice = "exo", weakEye: Eye | null = "left", w = 1000): Harness {
  stubDom();
  const toasts: string[] = [];
  const added: Added[] = [];
  const shell = {
    score: 0,
    isHeld: false,
    setHud() {},
    toast(text: string) {
      toasts.push(text);
    },
    note() {},
    levelUp() {},
    setHint() {},
    controls: { append() {} },
  };
  const world = {
    shell,
    rng: new Rng(7),
    w,
    h: w < 1000 ? 400 : 600,
    options: {},
    geometry: defaultGeometry(),
    weakEye,
    phoria,
    eyes: {
      clear() {},
      painter: () => ({
        add: (eye: string, dx: number, fn: (ctx: unknown) => void) => void added.push({ eye, dx, fn }),
        flush() {},
      }),
    },
  };
  const game = new AlignGame(world as unknown as GameWorld);
  return { game, inner: game as unknown as Inner, toasts, added, shell };
}

/** 把滑块拖到 to（0–100） */
function drag(t: Harness, to: number): void {
  t.inner.slider.value = String(to);
}

/** 按住（或者松开）「按住」 */
function hold(t: Harness, on: boolean): void {
  t.shell.isHeld = on;
  if (!on) t.game.onHold();
}

/** 顺利对准一题：拖到头、按住 2 秒、等下一题出来 */
function pass(t: Harness): void {
  drag(t, 100);
  hold(t, true);
  t.game.update(1);
  t.game.update(1.05);
  hold(t, false);
  t.game.update(1.3);
}

describe("圆环对齐", () => {
  // 这一条写反了，就要朝相反的方向才能把圆环对到方框里
  it("分离量对称分给两只眼：集合时左眼图层在右眼图层右边，和圆环画给哪只眼无关；散开反过来", () => {
    const ringLeft = ringParts(80, "left");
    expect(ringLeft.ring).toEqual({ eye: "left", dx: 40 });
    expect(ringLeft.frame).toEqual({ eye: "right", dx: -40 });
    const ringRight = ringParts(80, "right");
    expect(ringRight.frame.dx).toBeGreaterThan(ringRight.ring.dx);
    expect(ringParts(-80, "left").ring.dx).toBeLessThan(ringParts(-80, "left").frame.dx);
    expect(ringParts(-80, "right").frame.dx).toBeLessThan(ringParts(-80, "right").ring.dx);
  });

  it("画的时候圆环在非主视眼的图层里、方框在另一只眼的图层里；滑块拖到头才错开到这一题的分离量", () => {
    const t = make("exo", "left");
    drag(t, 100);
    t.game.render();
    const drawn = t.added
      .filter((a) => a.eye !== "both")
      .map((a) => {
        const names: string[] = [];
        const ctx = new Proxy({} as Record<string, unknown>, {
          get: (_, name) => () => void names.push(String(name)),
          set: () => true,
        });
        a.fn(ctx);
        return { eye: a.eye, dx: a.dx, shape: names.includes("arc") ? "ring" : names.includes("strokeRect") ? "frame" : "other" };
      });
    const ring = drawn.find((d) => d.shape === "ring");
    const frame = drawn.find((d) => d.shape === "frame");
    expect(ring?.eye).toBe("left");
    expect(frame?.eye).toBe("right");
    // 集合 4Δ：两样东西各让开一半
    const half = demandToPx(4, defaultGeometry()) / 2;
    expect(ring?.dx).toBeCloseTo(half, 6);
    expect(frame?.dx).toBeCloseTo(-half, 6);
  });

  it("滑块到头再按住 2 秒才算对准：分离量加 2Δ；两个方向轮着来，各记各的", () => {
    const t = make();
    const { game, inner } = t;
    expect(inner.side).toBe("converge");
    // 一直没拖滑块：按着也不算
    drag(t, 0);
    hold(t, true);
    game.update(3);
    expect(inner.level.converge).toBe(4);
    // 拖了一半：按着也不算
    drag(t, 50);
    game.update(3);
    expect(inner.level.converge).toBe(4);
    // 到了头：按满 2 秒
    drag(t, 92);
    game.update(1);
    game.update(0.95);
    expect(inner.level.converge).toBe(4);
    game.update(0.1);
    expect(inner.level.converge).toBe(6);
    expect(inner.peak).toEqual({ converge: 4, diverge: 0 });
    expect(game.metrics()).toMatchObject({ aligned: 1, peak: 4 });
    // 停一下以后换另一个方向，滑块回到 0
    hold(t, false);
    game.update(1.3);
    expect(inner.side).toBe("diverge");
    expect(inner.slider.value).toBe("0");
    // 这一题超时：退一档，已经在最小就不再退
    game.update(25.1);
    expect(inner.level.diverge).toBe(4);
    expect(game.metrics()).toMatchObject({ missed: 1, peak: 4 });
    game.update(2.1);
    expect(inner.side).toBe("converge");
    game.update(25.1);
    expect(inner.level.converge).toBe(4);
    expect(t.toasts.at(-1)).toContain("退到 4Δ");
  });

  it("先练重点那一侧：外隐斜和没确定的先集合，内隐斜先散开", () => {
    expect(make("exo").inner.side).toBe("converge");
    expect(make("unset").inner.side).toBe("converge");
    expect(make("eso").inner.side).toBe("diverge");
  });

  it("圆环交给非主视眼看；没选时两题一换", () => {
    const both = make("exo", null);
    expect(both.inner.ringEye).toBe("left");
    both.game.update(25.1);
    both.game.update(2.1);
    expect(both.inner.ringEye).toBe("right");
    both.game.update(25.1);
    both.game.update(2.1);
    expect(both.inner.ringEye).toBe("left");
    expect(make("exo", "right").inner.ringEye).toBe("right");
  });

  it("卡片上的成绩取两边里较弱的一侧；集合最多 24Δ、散开最多 16Δ", () => {
    const t = make();
    t.inner.level.converge = 24;
    t.inner.level.diverge = 16;
    pass(t);
    expect(t.game.metrics()).toMatchObject({ aligned: 1, converge: 24, diverge: 0, peak: 24 });
    pass(t);
    expect(t.inner.side).toBe("converge");
    expect(t.game.metrics()).toMatchObject({ aligned: 2, converge: 24, diverge: 16, peak: 16 });
    expect(t.toasts.at(-1)).toBe("对，这一侧已经是最大的量了");
  });

  it("画面窄时分离量到不了那么大：拖到头方框和圆环都还在画面里，到了这个数就不再加", () => {
    const t = make("exo", "left", 360);
    // 画面 360 宽，方框缩到 150：两边各留一个方框的宽度，换成棱镜度，再落到偶数档上
    const fit = Math.floor(pxToDemand(360 - 150 - 8, defaultGeometry()) / 2) * 2;
    expect(fit).toBeLessThan(16);
    t.inner.level.diverge = 16;
    // 第一题是集合，第二题散开：开始之前先压到画面放得下的量
    pass(t);
    pass(t);
    expect(t.inner.level).toEqual({ converge: 6, diverge: fit });
    for (let i = 0; i < 6; i++) pass(t);
    expect(t.inner.level).toEqual({ converge: fit, diverge: fit });
    expect(t.toasts.at(-1)).toBe("对，这一侧已经是最大的量了");
    // 拖到头时错开的量：方框的边离画面两边都还有一点空
    t.inner.slider.value = "100";
    t.game.render();
    const half = Math.abs(t.added.filter((a) => a.eye !== "both")[0].dx);
    expect(half + 75).toBeLessThan(180);
  });
});

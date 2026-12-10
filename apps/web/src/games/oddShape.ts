import { type Painter } from "../core/anaglyph";
import { arcsecToPx, eyeOffsets } from "../core/optics";
import type { Rng } from "../core/rng";
import { type Dot } from "../core/rds";
import { h } from "./dom";
import { polygon, type Ctx } from "./draw";
import { offsetsFor } from "./shared";
import { caption, depthRows, dots, markAnswer, StereoGame } from "./stereo";
import { LOAD_OPTION, type GameDef, type GameWorld } from "./types";

const COUNT = 5;
const DOT_R = 2.6;
/** 图形里每平方像素撒几个点。密一点，深浅更容易看出来 */
const DENSITY = 0.02;
/** 图形的边数。都是凸多边形，判断一个点在不在里面只要看它在每条边的同一侧 */
const KINDS = [3, 4, 5, 6, 8] as const;
const SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = KINDS.map((n) =>
  Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [Math.cos(a), Math.sin(a)] as const;
  }),
);

/** 正多边形（单位半径）里有没有这个点。kind 是 SHAPES 的下标 */
export function insideShape(kind: number, x: number, y: number): boolean {
  const pts = SHAPES[kind];
  const side = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  // 画面里 y 往下是大，顶点是顺时针排的；不用管方向，中心和点在同一侧就是在里面
  const centre = side(pts[0][0], pts[0][1], pts[1][0], pts[1][1], 0, 0);
  return pts.every((a, i) => {
    const b = pts[(i + 1) % pts.length];
    return side(a[0], a[1], b[0], b[1], x, y) * centre >= 0;
  });
}

/** 在半径 r 的图形里均匀撒点 */
function scatter(kind: number, r: number, density: number, rng: Rng): Dot[] {
  const n = SHAPES[kind].length;
  const area = (n / 2) * r * r * Math.sin((2 * Math.PI) / n);
  const want = Math.round(area * density);
  const list: Dot[] = [];
  while (list.length < want) {
    const x = rng.range(-1, 1);
    const y = rng.range(-1, 1);
    if (insideShape(kind, x, y)) list.push({ x: x * r, y: y * r });
  }
  return list;
}

interface Shape {
  x: number;
  y: number;
  /** 比别的图形近多少像素：正的浮在前面，负的凹在后面，0 是普通的 */
  depth: number;
  dots: Dot[];
}

/** 画一个图形：一圈轮廓，里面是撒的点。轮廓和点一起挪，整个图形都在同一个深度上 */
function drawShape(kind: number, r: number, lineWidth: number, list: ReadonlyArray<Dot>, dotR: number) {
  return (ctx: Ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = lineWidth;
    polygon(
      ctx,
      SHAPES[kind].map(([x, y]) => [x * r, y * r]),
    );
    ctx.stroke();
    dots(list, dotR)(ctx);
  };
}

export class OddShape extends StereoGame {
  private shapes: Shape[] = [];
  /** 深度不一样的那个是第几个、是更近还是更远、几个边 */
  private odd = 0;
  private near = false;
  private kind = 0;
  private radius = 40;

  constructor(world: GameWorld) {
    super(world, "odd-shape");
    world.shell.controls.append(
      ...Array.from({ length: COUNT }, (_, i) =>
        h("button", { class: "key-btn", type: "button", onclick: () => this.choose(i) }, h("kbd", null, String(i + 1))),
      ),
    );
  }

  protected nextTrial(): void {
    const { rng } = this.world;
    this.odd = rng.int(0, COUNT - 1);
    this.near = rng.int(0, 1) === 0;
    this.kind = rng.int(0, SHAPES.length - 1);
    this.build();
  }

  onResize(): void {
    this.build();
    super.onResize();
  }

  private build(): void {
    const { w, h, geometry, rng } = this.world;
    const gap = Math.min(w / (COUNT + 0.8), 210);
    const r = (this.radius = Math.min(58, h * 0.1, gap * 0.42));
    const y = h / 2 + 10;
    const extra = this.near ? 1 : -1;
    this.shapes = Array.from({ length: COUNT }, (_, i) => ({
      x: w / 2 + (i - (COUNT - 1) / 2) * gap,
      y,
      depth: i === this.odd ? extra * arcsecToPx(this.stair.value, geometry) : 0,
      dots: scatter(this.kind, r, DENSITY, rng),
    }));
  }

  private choose(i: number): void {
    if (i === this.odd) this.answer(true, this.near ? "对，它更近" : "对，它更远");
    else this.answer(false, `不对，第 ${this.odd + 1} 个${this.near ? "更近" : "更远"}`);
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w } = this.world;
    for (const s of this.shapes) {
      const o = offsetsFor(this.world, s.depth);
      const draw = drawShape(this.kind, this.radius, 4, s.dots, DOT_R);
      const place = (ctx: Ctx) => {
        ctx.save();
        ctx.translate(s.x, s.y);
        draw(ctx);
        ctx.restore();
      };
      p.add("left", o.left, place);
      p.add("right", o.right, place);
    }
    caption(p, w, "五个图形里有一个深度不一样，点出它", "它可能更近，也可能更远；也可以按 1–5");
    if (reveal) {
      const s = this.shapes[this.odd];
      markAnswer(p, s.x, s.y, this.radius + 14, this.lastOk, this.near ? "这个更近" : "这个更远");
    }
  }

  onPointer(x: number): void {
    if (this.shapes.length < COUNT) return;
    const first = this.shapes[0];
    const gap = this.shapes[1].x - first.x;
    const i = this.shapes.findIndex((s) => Math.abs(s.x - x) < gap / 2);
    if (i >= 0) this.choose(i);
  }

  onKey(key: string): void {
    const n = Number(key);
    if (n >= 1 && n <= COUNT) this.choose(n - 1);
  }
}

export const oddShape: GameDef = {
  id: "odd-shape",
  category: "stereo",
  name: "图形找异",
  en: "Odd Shape Out",
  blurb: "一排五个一模一样、撒满点的图形，其中一个处在不同的深度。靠立体感把它点出来。",
  how: [
    "戴上眼镜。一排五个图形，里面都撒满了点，看起来都在同一个深度上。",
    "其中只有一个和别的深浅不一样：可能朝你浮出来，也可能凹进去。盯一会儿就能看出来。",
    "点它，或者按它排第几的数字键 1–5。答对两次深浅差别变小，答错变大。",
  ],
  tip: {
    exo: "加上集合负荷后，要在多向内集合的状态下分辨深浅，这正是外隐斜最需要练的组合。",
    eso: "不加集合负荷，专心分辨深浅就好。",
    unset: "可以加一点集合负荷，在向内集合的状态下分辨深浅。还不确定自己是哪一种隐斜时，先保持不加。",
  },
  controls: "点出深浅不一样的那个图形，或按 1–5",
  seconds: 110,
  difficulty: "beginner",
  options: [LOAD_OPTION],
  result: depthRows,
  create: (world) => new OddShape(world),
  preview(eyes, w, h, rng) {
    eyes.clear();
    const p: Painter = eyes.painter();
    // 竖版的小图上排不下五个：中间一个、四角各一个。横幅上排成一行
    const tall = h > w;
    const r = tall ? Math.min(w, h) * 0.17 : Math.min(h * 0.26, (w / 5.6) * 0.4);
    const spots: ReadonlyArray<readonly [number, number]> = tall
      ? [
          [0, 0],
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]
      : [
          [-2, 0],
          [-1, 0],
          [0, 0],
          [1, 0],
          [2, 0],
        ];
    const step = r * (tall ? 1.5 : 2.5);
    const kind = 1;
    for (let i = 0; i < COUNT; i++) {
      // 第一个浮在前面。预览图不带集合负荷，位移直接给
      const o = eyeOffsets(i === 0 ? Math.min(w, h) * 0.05 : 0);
      const draw = (ctx: Ctx) => {
        ctx.save();
        ctx.translate(w / 2 + spots[i][0] * step, h / 2 + spots[i][1] * step);
        drawShape(kind, r, 2, scatter(kind, r, 0.05, rng), 1.6)(ctx);
        ctx.restore();
      };
      p.add("left", o.left, draw);
      p.add("right", o.right, draw);
    }
    p.flush();
  },
};

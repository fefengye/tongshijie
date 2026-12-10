import { BOTH_COLOR, type Anaglyph, type Painter } from "../core/anaglyph";
import { fmtAmount } from "../core/format";
import { demandToPx, eyeOffsets } from "../core/optics";
import { directionName, generateRdsField, type Direction, type Dot } from "../core/rds";
import type { PhoriaChoice } from "../core/phoria";
import { polygon, type Ctx } from "./draw";
import { h } from "./dom";
import { sideNote, tipsOf } from "./fusion";
import { caption } from "./stereo";
import { previous } from "./shared";
import { SIGN, type Side } from "./tips";
import type { Game, GameDef, GameWorld, ResultRow } from "./types";

/** 最小的量（棱镜度）；集合能到的比散开大 */
const MIN = 4;
const MAX: Record<Side, number> = { converge: 24, diverge: 16 };
/** 答对两次加多少、答错一次退多少 */
const STEP = 2;
/** 箭头比背景再近多少像素：故意给一个粗的深度，两幅一叠上箭头就浮出来，考的不是立体视锐 */
const EXTRA = 6;
const DOT_R = 2.4;
const ARROWS: ReadonlyArray<[Direction, string]> = [
  [0, "→"],
  [1, "↓"],
  [2, "←"],
  [3, "↑"],
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 箭头（按指向右边写）自己的坐标：u 沿着指的方向，v 垂直于它 */
function inArrow(u: number, v: number, len: number): boolean {
  if (u < -len * 0.5 || u > len * 0.5 || Math.abs(v) > len * 0.3) return false;
  return u <= len * 0.1 ? Math.abs(v) <= len * 0.13 : Math.abs(v) <= ((len * 0.5 - u) / (len * 0.4)) * len * 0.3;
}

/** 把「单眼中心」的坐标转进箭头自己的坐标。指向依次是右、下、左、上，和 core/rds 的 eMask 一样 */
function toArrow(x: number, y: number, dir: Direction): [number, number] {
  let u = x;
  let v = y;
  for (let i = 0; i < dir; i++) [u, v] = [v, -u];
  return [u, v];
}

/** 箭头占了哪些点：center 是箭头的中心 */
export function arrowMask(cx: number, cy: number, len: number, dir: Direction): (x: number, y: number) => boolean {
  return (x, y) => {
    const [u, v] = toArrow(x - cx, y - cy, dir);
    return inArrow(u, v, len);
  };
}

/** 把箭头自己坐标里的一个点换回「单眼中心」的坐标（toArrow 的逆） */
function arrowPoint(cx: number, cy: number, u: number, v: number, dir: Direction): [number, number] {
  for (let i = 0; i < dir; i++) [u, v] = [-v, u];
  return [cx + u, cy + v];
}

/** 箭头的尖在哪儿：答错时说明箭头朝哪边，测试也用它核对方向 */
export function arrowTip(cx: number, cy: number, len: number, dir: Direction): [number, number] {
  return arrowPoint(cx, cy, len * 0.5, 0, dir);
}

/** 箭头的轮廓：一根杆加一个三角头 */
function arrowPath(ctx: Ctx, cx: number, cy: number, len: number, dir: Direction): void {
  const pts: ReadonlyArray<readonly [number, number]> = [
    [-0.5, -0.13],
    [0.1, -0.13],
    [0.1, -0.3],
    [0.5, 0],
    [0.1, 0.3],
    [0.1, 0.13],
    [-0.5, 0.13],
  ];
  polygon(
    ctx,
    pts.map(([u, v]) => arrowPoint(cx, cy, u * len, v * len, dir)),
  );
}

/** 四个角的记号：把四个角都看成重合，两幅点阵就叠成一幅了 */
function corners(ctx: Ctx, x: number, y: number, w: number, hgt: number): void {
  const arm = 18;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [sx, sy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const px = x + sx * w;
    const py = y + sy * hgt;
    ctx.moveTo(px + (1 - 2 * sx) * arm, py);
    ctx.lineTo(px, py);
    ctx.lineTo(px, py + (1 - 2 * sy) * arm);
  }
  ctx.stroke();
}

export class DotFuse implements Game {
  /** 现在的量（棱镜度）。答对两次加一档，答错退一档 */
  private level: number;
  private streak = 0;
  private peak = 0;
  private correct = 0;
  private wrong = 0;
  private dir: Direction = 0;
  private left: Dot[] = [];
  private right: Dot[] = [];
  private panel = { x: 0, y: 0, w: 0, h: 0, len: 0 };
  /** 答完一题停多久再出下一题 */
  private lock = 0;
  /** 答错以后把箭头描出来给她看，还剩多久 */
  private reveal = 0;
  private dirty = true;
  private readonly id: string;

  constructor(
    private readonly world: GameWorld,
    private readonly side: Side,
  ) {
    this.id = side === "converge" ? "converge-dots" : "diverge-dots";
    // 从上次成绩的下面一点起步，省掉一串太容易的题
    const prev = previous(this.id, "peak");
    this.level = clamp(Math.round(((prev ?? MIN) * 0.6) / STEP) * STEP, MIN, MAX[side]);
    this.build();
    world.shell.controls.append(
      ...ARROWS.map(([d, key]) =>
        h(
          "button",
          {
            class: "key-btn",
            type: "button",
            onclick: () => this.choose(d),
          },
          h("kbd", null, key),
          `朝${directionName(d)}`,
        ),
      ),
    );
  }

  /** 背景的视差（像素）。集合是正的（交叉），散开是负的（非交叉） */
  private basePx(): number {
    return SIGN[this.side] * demandToPx(this.level, this.world.geometry);
  }

  private build(): void {
    const { w, h, geometry, rng } = this.world;
    const base = SIGN[this.side] * demandToPx(this.level, geometry);
    // 两幅点阵左右错开这么多，合起来要放得下
    const pw = Math.max(220, Math.min(640, w - Math.abs(base) - 48));
    const ph = Math.max(150, Math.min(400, h - 170));
    const len = Math.min(pw, ph) * 0.62;
    const mask = arrowMask(pw / 2, ph / 2, len, this.dir);
    const field = generateRdsField({
      width: pw,
      height: ph,
      base,
      maxDepth: EXTRA,
      density: 0.012,
      rng,
      depth: (x, y) => (mask(x, y) ? EXTRA : 0),
    });
    this.left = field.left;
    this.right = field.right;
    this.panel = { x: w / 2 - pw / 2, y: h / 2 + 14 - ph / 2, w: pw, h: ph, len };
  }

  private next(): void {
    this.dir = this.world.rng.int(0, 3) as Direction;
    this.reveal = 0;
    this.build();
    this.dirty = true;
  }

  onResize(): void {
    this.build();
    this.dirty = true;
  }

  private choose(d: Direction): void {
    if (this.lock > 0) return;
    const shell = this.world.shell;
    const amount = fmtAmount(this.level, 0);
    this.dirty = true;
    if (d === this.dir) {
      this.correct++;
      this.streak++;
      this.peak = Math.max(this.peak, this.level);
      shell.note(true);
      shell.score += 10;
      if (this.streak >= 2) {
        this.streak = 0;
        if (this.level < MAX[this.side]) {
          this.level = Math.min(MAX[this.side], this.level + STEP);
          shell.levelUp();
          shell.toast(`对，加到 ${fmtAmount(this.level, 0)}`, "ok");
        } else shell.toast("对，已经是最大的量了", "ok");
      } else shell.toast("对", "ok");
      this.reveal = 0;
      this.lock = 0.6;
      return;
    }
    this.wrong++;
    this.streak = 0;
    const before = this.level;
    shell.note(false);
    shell.score = Math.max(0, shell.score - 5);
    this.level = Math.max(MIN, this.level - STEP);
    shell.toast(
      this.level === before ? `不对，箭头朝${directionName(this.dir)}` : `不对，箭头朝${directionName(this.dir)}。从 ${amount} 退到 ${fmtAmount(this.level, 0)}`,
      "bad",
    );
    this.reveal = 1.8;
    this.lock = 1.8;
  }

  update(dt: number): void {
    if (this.lock > 0) {
      this.lock -= dt;
      this.reveal = Math.max(0, this.reveal - dt);
      if (this.lock <= 0) this.next();
    }
    const name = this.side === "converge" ? "集合" : "散开";
    this.world.shell.setHud({ level: `${name} ${fmtAmount(this.level, 0)}`, info: `认出过 ${fmtAmount(this.peak, 0)}` });
  }

  onKey(key: string): void {
    const map: Record<string, Direction> = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 };
    if (key in map) this.choose(map[key]);
  }

  render(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const { eyes, w } = this.world;
    const { x, y } = this.panel;
    const p = eyes.painter();
    eyes.clear();
    const dots =
      (list: Dot[]): ((ctx: Ctx) => void) =>
      (ctx) => {
        ctx.beginPath();
        for (const d of list) {
          ctx.moveTo(x + d.x + DOT_R, y + d.y);
          ctx.arc(x + d.x, y + d.y, DOT_R, 0, Math.PI * 2);
        }
        ctx.fill();
      };
    p.add("left", 0, dots(this.left));
    p.add("right", 0, dots(this.right));
    // 四个角的记号跟着各自那一幅点阵走
    const o = eyeOffsets(this.basePx());
    for (const eye of ["left", "right"] as const) p.add(eye, o[eye], (ctx) => corners(ctx, x, y, this.panel.w, this.panel.h));
    const title = this.side === "converge" ? "向内对眼，把两幅点阵叠成一幅" : "放松看远，把两幅点阵叠成一幅";
    caption(p, w, title, "叠好以后中间浮出一个箭头，按它指的方向");
    if (this.reveal > 0) {
      // 箭头的轮廓画在箭头所在的深度上：叠着看点阵时，它正好盖在浮出来的箭头上
      const oArrow = eyeOffsets(this.basePx() + EXTRA);
      const outline = (ctx: Ctx) => {
        ctx.strokeStyle = BOTH_COLOR;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        arrowPath(ctx, x + this.panel.w / 2, y + this.panel.h / 2, this.panel.len, this.dir);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      p.add("left", oArrow.left, outline);
      p.add("right", oArrow.right, outline);
    }
    p.flush();
  }

  metrics(): Record<string, number> {
    return { peak: this.peak, level: this.level, correct: this.correct, wrong: this.wrong };
  }
}

const result =
  (side: Side) =>
  (m: Record<string, number>, phoria: PhoriaChoice): ResultRow[] => {
    const rows: ResultRow[] = [
      { label: side === "converge" ? "认出箭头的最大集合量" : "认出箭头的最大散开量", value: fmtAmount(m.peak ?? 0), note: sideNote(side, phoria) },
      { label: "答对 / 答错", value: `${m.correct ?? 0} / ${m.wrong ?? 0}` },
    ];
    if ((m.wrong ?? 0) > (m.correct ?? 0) * 2) {
      rows[1].note = `两幅点阵叠不到一起，或者叠起来也看不出箭头：先把「${side === "converge" ? "集合保持" : "散开保持"}」练稳一点再来。`;
    }
    return rows;
  };

function preview(sign: 1 | -1): GameDef["preview"] {
  return (eyes: Anaglyph, w: number, h: number, rng) => {
    const base = sign * Math.min(w, h) * 0.22;
    const pw = w * 0.72;
    const ph = h * 0.74;
    const len = Math.min(pw, ph) * 0.7;
    const mask = arrowMask(pw / 2, ph / 2, len, 0);
    const field = generateRdsField({
      width: pw,
      height: ph,
      base,
      maxDepth: EXTRA,
      density: 0.05,
      rng,
      depth: (x, y) => (mask(x, y) ? EXTRA : 0),
    });
    const x = w / 2 - pw / 2;
    const y = h / 2 - ph / 2;
    const r = Math.max(1.2, Math.min(w, h) * 0.007);
    eyes.clear();
    const p: Painter = eyes.painter();
    const dots =
      (list: Dot[]): ((ctx: Ctx) => void) =>
      (ctx) => {
        ctx.beginPath();
        for (const d of list) {
          ctx.moveTo(x + d.x + r, y + d.y);
          ctx.arc(x + d.x, y + d.y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      };
    p.add("left", 0, dots(field.left));
    p.add("right", 0, dots(field.right));
    const o = eyeOffsets(base);
    for (const eye of ["left", "right"] as const) p.add(eye, o[eye], (ctx) => corners(ctx, x, y, pw, ph));
    p.flush();
  };
}

function define(side: Side, id: string, name: string, en: string, blurb: string, how: string[], controls: string): GameDef {
  return {
    id,
    category: "fusion",
    name,
    en,
    blurb,
    how,
    tip: tipsOf(side),
    controls,
    seconds: 110,
    difficulty: "advanced",
    side,
    result: result(side),
    create: (world) => new DotFuse(world, side),
    preview: preview(SIGN[side]),
  };
}

export const convergeDots: GameDef = define(
  "converge",
  "converge-dots",
  "集合点阵",
  "Convergence Dots",
  "两幅一模一样、左右错开的随机点阵。向内对眼把它们叠成一幅，中间会浮出一个箭头：认出它朝哪边。",
  [
    "戴上眼镜。画面里是两幅一模一样、左右错开的点阵，四角各有一个记号。",
    "像看鼻尖一样向内对眼，让四个角的记号两两重合：两幅点阵就叠成了一幅，会显得更近、更亮。",
    "叠好以后中间浮出一个箭头。按它指的方向：画面下面有四个按钮，或者按方向键。",
    "答对两次，两幅点阵错开得更多（集合量加大）；答错就退回去一点。",
  ],
  "箭头朝哪边，就按哪个方向键",
);

export const divergeDots: GameDef = define(
  "diverge",
  "diverge-dots",
  "散开点阵",
  "Divergence Dots",
  "两幅一模一样、左右错开的随机点阵。像看远处一样放松，把它们叠成一幅，中间会浮出一个箭头：认出它朝哪边。",
  [
    "戴上眼镜。画面里是两幅一模一样、左右错开的点阵，四角各有一个记号。",
    "像看远处一样放松（想象隔着屏幕看更远的地方），让四个角的记号两两重合：两幅点阵就叠成了一幅，会显得更远、更大。",
    "叠好以后中间浮出一个箭头。按它指的方向：画面下面有四个按钮，或者按方向键。",
    "答对两次，两幅点阵错开得更多（散开量加大）；答错就退回去一点。",
  ],
  "箭头朝哪边，就按哪个方向键",
);

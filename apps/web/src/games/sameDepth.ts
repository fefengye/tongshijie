import { BOTH_COLOR, type Painter } from "../core/anaglyph";
import { arcsecToPx } from "../core/optics";
import type { Rng } from "../core/rng";
import { type Dot, generateRdsField } from "../core/rds";
import { h } from "./dom";
import { circle, text } from "./draw";
import { offsetsFor } from "./shared";
import { caption, depthRows, dots, StereoGame } from "./stereo";
import { LOAD_OPTION, type GameDef, type GameWorld } from "./types";

const DOT_R = 2.6;
/** 右边四个候选的位置：左上、右上、左下、右下 */
const SPOTS: ReadonlyArray<readonly [string, string]> = [
  ["1", "左上"],
  ["2", "右上"],
  ["3", "左下"],
  ["4", "右下"],
];

interface Disc {
  x: number;
  y: number;
  /** 比目标近多少像素：0 和目标同深，正的更近，负的更远 */
  d: number;
}

interface Picture {
  left: Dot[];
  right: Dot[];
  r: number;
  /** 第 i 个候选在哪；-1 是目标 */
  spot(i: number): Disc;
}

/** 圆盘的半径。横着摆：一排放得下目标和两列候选，上下放得下两行。竖着摆：目标在上、候选在下 */
function radiusFor(fw: number, fh: number): number {
  return fh > fw ? Math.min(62, (fw / 2 - 8) / 3.6, fh / 8.4) : Math.min(62, (fh / 2 - 24) / 3.6, (fw / 2 - 24) / 5.94);
}

/**
 * 摆出五个圆盘并生成里面的点：目标是 0 号，四个候选各带着自己的深度（depths）。
 * 只有圆盘里有点，点数却按整个画面算，所以密度按圆盘占画面的比例放大
 */
function discsPicture(fw: number, fh: number, r: number, depths: readonly number[], density: number, rng: Rng): Picture {
  const gap = r * 2.6;
  const spot = (i: number): Disc => {
    const d = i < 0 ? 0 : depths[i];
    // 竖着的画面（卡片的小图）放不下一排，目标挪到上面
    if (fh > fw) return i < 0 ? { x: fw / 2, y: r * 1.4, d } : { x: fw / 2 + (i % 2 === 0 ? -gap : gap), y: r * (i < 2 ? 4.4 : 7), d };
    const cx = fw / 2 + 0.9 * gap;
    return i < 0 ? { x: cx - 2.8 * gap, y: fh / 2, d } : { x: cx + (i % 2 === 0 ? -gap : gap), y: fh / 2 + (i < 2 ? -gap : gap), d };
  };
  const discs = [spot(-1), ...depths.map((_, i) => spot(i))];
  const rr = r * r;
  const field = generateRdsField({
    width: fw,
    height: fh,
    base: 0,
    maxDepth: Math.max(0, ...depths),
    density: (density * fw * fh) / (5 * Math.PI * rr),
    depth: (x, y) => {
      for (const c of discs) {
        const dx = x - c.x;
        const dy = y - c.y;
        if (dx * dx + dy * dy <= rr) return c.d;
      }
      return null;
    },
    rng,
  });
  return { left: field.left, right: field.right, r, spot };
}

export class SameDepth extends StereoGame {
  /** 和目标同深的是第几个候选，以及四个候选各比目标近多少像素。
   *  不能叫 correct：那是父类数答对了几次的计数 */
  private same = 0;
  private depths: number[] = [0, 0, 0, 0];
  private box = { w: 0, h: 0, x: 0, y: 0 };
  /** 建好以后才有，见 build */
  private pic!: Picture;

  constructor(world: GameWorld) {
    super(world, "same-depth");
    world.shell.controls.append(
      ...SPOTS.map(([key, name], i) =>
        h(
          "button",
          { class: "key-btn", type: "button", onclick: () => this.choose(i) },
          h("kbd", null, key),
          name,
        ),
      ),
    );
  }

  protected nextTrial(): void {
    const { rng, geometry } = this.world;
    const d = arcsecToPx(this.stair.value, geometry);
    // 一个和目标同深，一个更近，一个更远，一个差得更多（更近或者更远）；打乱以后发下去
    const depths = [0, d, -d, rng.int(0, 1) === 0 ? 2 * d : -2 * d];
    for (let i = depths.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [depths[i], depths[j]] = [depths[j], depths[i]];
    }
    this.depths = depths;
    this.same = depths.indexOf(0);
    this.build();
  }

  onResize(): void {
    this.build();
    super.onResize();
  }

  private build(): void {
    const { w, h, rng } = this.world;
    const fw = Math.max(240, Math.min(w - 60, 860));
    const fh = Math.max(160, Math.min(h - 150, 420));
    this.pic = discsPicture(fw, fh, radiusFor(fw, fh), this.depths, 0.012, rng);
    this.box = { w: fw, h: fh, x: (w - fw) / 2, y: (h - fh) / 2 + 10 };
  }

  private choose(i: number): void {
    if (i === this.same) this.answer(true, "对，它和目标一样深浅");
    else this.answer(false, `不对，是 ${this.same + 1} 号`);
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w } = this.world;
    const o = offsetsFor(this.world);
    const { x: bx, y: by } = this.box;
    const { left, right, r, spot } = this.pic;
    p.add("left", o.left, dots(left, DOT_R, bx, by));
    p.add("right", o.right, dots(right, DOT_R, bx, by));
    const target = spot(-1);
    p.add("both", 0, (ctx) => {
      text(ctx, "目标", bx + target.x, by + target.y + r + 22, 16, "center", 400);
      SPOTS.forEach(([key], i) => {
        const c = spot(i);
        text(ctx, key, bx + c.x, by + c.y + r + 22, 16, "center", 400);
      });
    });
    caption(p, w, "右边四个里，哪个和左边的目标处在同一深度？", "点出来，或者按 1–4");
    if (reveal) {
      const c = spot(this.same);
      p.add("both", 0, (ctx) => {
        ctx.strokeStyle = BOTH_COLOR;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        circle(ctx, bx + c.x, by + c.y, r + 10);
        ctx.stroke();
        ctx.setLineDash([]);
        // 字写在圈上面：落在白色的点上就看不清了
        if (!this.lastOk) text(ctx, "这个", bx + c.x, by + c.y - r - 26, 24, "center", 700);
      });
    }
  }

  onPointer(px: number, py: number): void {
    // 点在哪一个候选附近就选它；离得远不算
    let pick = -1;
    for (let i = 0; i < SPOTS.length; i++) {
      const c = this.pic.spot(i);
      if (Math.hypot(px - this.box.x - c.x, py - this.box.y - c.y) < this.pic.r * 1.4) pick = i;
    }
    if (pick >= 0) this.choose(pick);
  }

  onKey(key: string): void {
    const n = Number(key);
    if (n >= 1 && n <= SPOTS.length) this.choose(n - 1);
  }
}

export const sameDepth: GameDef = {
  id: "same-depth",
  category: "stereo",
  name: "同层圆点",
  en: "Same Depth",
  blurb: "左边一个目标圆点，右边四个候选：只有一个和它处在同一深度。比的是精细的深浅分辨。",
  how: [
    "戴上眼镜。左边是一个圆点做目标，右边有四个候选圆点，里面都是随机点。",
    "右边四个里只有一个和目标处在同一深度，另外三个有的更近、有的更远。比一比，把它点出来。",
    "也可以按它位置对应的数字键 1–4。答对两次深浅差别变小，答错变大。",
  ],
  tip: {
    exo: "加上集合负荷后，要在多向内集合的状态下分辨很小的深浅差别，这正是外隐斜最需要练的组合。",
    eso: "不加集合负荷，专心分辨深浅就好。",
    unset: "可以加一点集合负荷，在向内集合的状态下分辨深浅。还不确定自己是哪一种隐斜时，先保持不加。",
  },
  controls: "点出和目标处在同一深度的那个圆点，或按 1–4",
  seconds: 110,
  difficulty: "intermediate",
  options: [LOAD_OPTION],
  result: depthRows,
  create: (world) => new SameDepth(world),
  preview(eyes, w, h, rng) {
    // 第 3 个和目标一样（两眼重合，不戴眼镜看是白的），另外三个一近、一远、一更近
    const pic = discsPicture(w, h, radiusFor(w, h), [14, -12, 0, 12], 0.045, rng);
    eyes.clear();
    const p: Painter = eyes.painter();
    p.add("left", 0, dots(pic.left, 1.7));
    p.add("right", 0, dots(pic.right, 1.7));
    p.flush();
  },
};

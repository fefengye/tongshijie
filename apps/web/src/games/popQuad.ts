import { BOTH_COLOR, type Painter } from "../core/anaglyph";
import { arcsecToPx, eyeOffsets } from "../core/optics";
import { type Dot, generateRds } from "../core/rds";
import { h } from "./dom";
import { text, type Ctx } from "./draw";
import { offsetsFor } from "./shared";
import { caption, depthRows, dots, StereoGame } from "./stereo";
import { LOAD_OPTION, type GameDef, type GameWorld } from "./types";

const DOT_R = 2.4;
/** 点每隔多久全部换一批。换得够快，单眼看永远是新的噪点 */
const REGEN = 0.12;
/** 四块按阅读的顺序：左上、右上、左下、右下 */
const QUADS: ReadonlyArray<readonly [string, string]> = [
  ["1", "左上"],
  ["2", "右上"],
  ["3", "左下"],
  ["4", "右下"],
];

export class PopQuad extends StereoGame {
  /** 浮起来的那块是四块里的第几块 */
  private quad = 0;
  private left: Dot[] = [];
  private right: Dot[] = [];
  private box = { w: 0, h: 0, x: 0, y: 0 };
  private tick = 0;

  constructor(world: GameWorld) {
    super(world, "pop-quadrant");
    world.shell.controls.append(
      ...QUADS.map(([key, name], i) =>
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
    this.quad = this.world.rng.int(0, 3);
    this.build();
  }

  onResize(): void {
    this.build();
    super.onResize();
  }

  update(dt: number): void {
    super.update(dt);
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = REGEN;
      this.build();
      this.dirty = true;
    }
  }

  /** 现在的视差（像素）：浮起来的那块用交叉视差，比背景近 */
  private disparity(): number {
    return arcsecToPx(this.stair.value, this.world.geometry);
  }

  private build(): void {
    const { w, h, rng } = this.world;
    const fw = Math.max(200, Math.min(w - 60, 760));
    const fh = Math.max(160, Math.min(h - 150, 460));
    const q = this.quad;
    const rds = generateRds({
      width: fw,
      height: fh,
      disparity: this.disparity(),
      density: 0.012,
      // 第 q 块：左半边还是右半边、上半边还是下半边
      mask: (x, y) => (x < fw / 2) === (q % 2 === 0) && (y < fh / 2) === (q < 2),
      rng,
    });
    this.box = { w: fw, h: fh, x: (w - fw) / 2, y: (h - fh) / 2 + 10 };
    this.left = rds.left;
    this.right = rds.right;
  }

  private choose(i: number): void {
    if (i === this.quad) this.answer(true, `对，${QUADS[i][1]}那块浮在前面`);
    else this.answer(false, `不对，是${QUADS[this.quad][1]}那块`);
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w } = this.world;
    const o = offsetsFor(this.world);
    const { x, y, w: fw, h: fh } = this.box;
    p.add("left", o.left, dots(this.left, DOT_R, x, y));
    p.add("right", o.right, dots(this.right, DOT_R, x, y));
    // 十字分隔线画给两只眼看：浮起的那块和旁边的点阵在一只眼里会错开半个视差，
    // 交界处有一条没有点的缝，单眼看就是线索。用线把它盖住
    const bar = Math.max(8, this.disparity() + 6);
    const split = (ctx: Ctx) => {
      ctx.fillStyle = "#fff";
      ctx.fillRect(x + fw / 2 - bar / 2, y, bar, fh);
      ctx.fillRect(x, y + fh / 2 - bar / 2, fw, bar);
    };
    p.add("left", o.left, split);
    p.add("right", o.right, split);
    // 数字写在点阵外面的四个角上，和按键 1–4 对应
    const corners: ReadonlyArray<readonly [number, number, CanvasTextAlign]> = [
      [x - 14, y - 18, "right"],
      [x + fw + 14, y - 18, "left"],
      [x - 14, y + fh + 18, "right"],
      [x + fw + 14, y + fh + 18, "left"],
    ];
    p.add("both", 0, (ctx) => {
      ctx.globalAlpha = 0.75;
      QUADS.forEach(([key], i) => text(ctx, key, corners[i][0], corners[i][1], 16, corners[i][2], 400));
      ctx.globalAlpha = 1;
    });
    caption(p, w, "四块点阵里有一块浮在前面，点出它", "点一直在换，单眼看不出是哪块；也可以按 1–4");
    if (reveal) {
      // 虚线框出浮起来的那块
      const qx = x + (this.quad % 2 === 0 ? 0 : fw / 2);
      const qy = y + (this.quad < 2 ? 0 : fh / 2);
      p.add("both", 0, (ctx) => {
        ctx.strokeStyle = BOTH_COLOR;
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.strokeRect(qx + 16, qy + 16, fw / 2 - 32, fh / 2 - 32);
        ctx.setLineDash([]);
        // 虚线落在噪点上不容易看清，中间再写一句
        text(ctx, "这块", qx + fw / 4, qy + fh / 4, 32, "center", 700);
      });
    }
  }

  onPointer(px: number, py: number): void {
    const lx = px - this.box.x;
    const ly = py - this.box.y;
    if (lx < 0 || ly < 0 || lx >= this.box.w || ly >= this.box.h) return;
    this.choose((ly < this.box.h / 2 ? 0 : 2) + (lx < this.box.w / 2 ? 0 : 1));
  }

  onKey(key: string): void {
    const n = Number(key);
    if (n >= 1 && n <= 4) this.choose(n - 1);
  }

}

export const popQuadrant: GameDef = {
  id: "pop-quadrant",
  category: "stereo",
  name: "四格找凸",
  en: "Pop-Out Quadrant",
  blurb: "满屏的随机点不停地换，其中一块浮在前面。单眼看只是噪点，融合以后才找得到是哪一块。",
  how: [
    "戴上眼镜。画面分成四块，点每秒换八次左右，任何一只眼单独看都只是噪点。有光敏性癫痫史请不要玩这一个。",
    "让画面保持单一：四块里有一块会浮到前面来。点它，或者按它位置对应的数字键 1–4。",
    "答错时会用虚线框出那一块。答对两次视差变小，更难看出来。",
  ],
  tip: {
    exo: "点和点之间没有任何轮廓可循，完全靠双眼配合。加上集合负荷，等于在练集合的同时练精细立体视。",
    eso: "点和点之间没有任何轮廓可循，完全靠双眼配合。不加集合负荷，先把它看稳。",
    unset: "点和点之间没有任何轮廓可循，完全靠双眼配合。还不确定自己是哪一种隐斜时，先不加集合负荷。",
  },
  controls: "点出浮在前面的那一块，或按 1–4（左上、右上、左下、右下）",
  seconds: 110,
  difficulty: "advanced",
  options: [LOAD_OPTION],
  result: depthRows,
  create: (world) => new PopQuad(world),
  preview(eyes, w, h, rng) {
    eyes.clear();
    const p: Painter = eyes.painter();
    const rds = generateRds({
      width: w,
      height: h,
      disparity: 6,
      density: 0.05,
      mask: (x, y) => x >= w / 2 && y < h / 2,
      rng,
    });
    const o = eyeOffsets(6);
    for (const [eye, list] of [
      ["left", rds.left],
      ["right", rds.right],
    ] as const) {
      p.add(eye, o[eye], (ctx) => {
        dots(list, 1.5)(ctx);
        ctx.fillStyle = "#fff";
        ctx.fillRect(w / 2 - 5, 0, 10, h);
        ctx.fillRect(0, h / 2 - 4, w, 8);
      });
    }
    p.flush();
  },
};

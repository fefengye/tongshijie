import { BOTH_COLOR, type Painter } from "../core/anaglyph";
import { arcsecToPx, eyeOffsets } from "../core/optics";
import { directionName, eMask, generateRds, type Direction, type Dot } from "../core/rds";
import { h } from "./dom";
import { eOutline, type Ctx } from "./draw";
import { offsetsFor } from "./shared";
import { caption, stereoRows, StereoGame } from "./stereo";
import { LOAD_OPTION, type GameDef, type GameWorld } from "./types";

const DOT_R = 2.6;
const ARROWS: ReadonlyArray<[Direction, string, string]> = [
  [0, "→", "右"],
  [1, "↓", "下"],
  [2, "←", "左"],
  [3, "↑", "上"],
];

class HiddenE extends StereoGame {
  private left: Dot[] = [];
  private right: Dot[] = [];
  private dir: Direction = 0;
  private box = { w: 0, h: 0, x: 0, y: 0, size: 0, bar: 0 };

  constructor(world: GameWorld) {
    super(world, "hidden-e");
    world.shell.controls.append(
      ...ARROWS.map(([d, key, name]) =>
        h(
          "button",
          {
            class: "key-btn",
            type: "button",
            onclick: () => this.choose(d),
          },
          h("kbd", null, key),
          `朝${name}`,
        ),
      ),
    );
  }

  protected nextTrial(): void {
    this.dir = this.world.rng.int(0, 3) as Direction;
    this.build();
  }

  onResize(): void {
    this.build();
    super.onResize();
  }

  private build(): void {
    const { w, h, geometry, rng } = this.world;
    const fw = Math.max(200, Math.min(w - 60, 760));
    const fh = Math.max(160, Math.min(h - 150, 480));
    const size = Math.max(70, Math.min(fw, fh) * 0.42);
    const bar = size / 5;
    const rds = generateRds({
      width: fw,
      height: fh,
      disparity: arcsecToPx(this.stair.value, geometry),
      density: 0.011,
      mask: eMask(fw / 2, fh / 2, size, bar, this.dir),
      rng,
    });
    this.box = { w: fw, h: fh, x: (w - fw) / 2, y: (h - fh) / 2 + 10, size, bar };
    this.left = rds.left;
    this.right = rds.right;
  }

  private choose(d: Direction): void {
    const ok = d === this.dir;
    this.answer(ok, ok ? "对" : `不对，开口朝${directionName(this.dir)}`);
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w } = this.world;
    const o = offsetsFor(this.world);
    const { x: bx, y: by } = this.box;
    const dots =
      (list: Dot[]) =>
      (ctx: Ctx) => {
        ctx.beginPath();
        for (const d of list) {
          const x = bx + d.x;
          const y = by + d.y;
          ctx.moveTo(x + DOT_R, y);
          ctx.arc(x, y, DOT_R, 0, Math.PI * 2);
        }
        ctx.fill();
      };
    p.add("left", o.left, dots(this.left));
    p.add("right", o.right, dots(this.right));
    caption(p, w, "藏着一个 E，开口朝哪边？", "看着只是噪点时，先确认画面是单一的，再多看一会儿");
    if (reveal && !this.lastOk) {
      p.add("both", 0, (ctx) => {
        ctx.strokeStyle = BOTH_COLOR;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        eOutline(ctx, bx + this.box.w / 2, by + this.box.h / 2, this.box.size, this.box.bar, this.dir);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }
  }

  onKey(key: string): void {
    const map: Record<string, Direction> = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 };
    if (key in map) this.choose(map[key]);
  }
}

export const hiddenE: GameDef = {
  id: "hidden-e",
  category: "stereo",
  name: "点阵藏形",
  en: "Hidden E",
  blurb: "经典随机点立体图：单眼看只是噪点，融合后才浮出一个 E。判断它的开口方向。",
  how: [
    "戴上眼镜。画面看起来只是随机的小点，任何一只眼单独看都没有图形。",
    "让画面保持单一，盯一会儿，中间会浮出一个 E。按它开口朝向的方向键。",
    "答错时会用虚线标出刚才的 E，记住它在哪、多大。",
  ],
  tip: {
    exo: "随机点图完全靠双眼配合，没有单眼线索。加上集合负荷，等于在练集合的同时练精细立体视。",
    eso: "随机点图完全靠双眼配合，没有单眼线索。不加集合负荷，先把它看稳。",
    unset: "随机点图完全靠双眼配合，没有单眼线索。还不确定自己是哪一种隐斜时，先不加集合负荷。",
  },
  controls: "E 的开口朝哪边，就按哪个方向键",
  seconds: 110,
  difficulty: "advanced",
  classic: true,
  options: [LOAD_OPTION],
  result: stereoRows,
  create: (world) => new HiddenE(world),
  preview(eyes, w, h, rng) {
    const size = Math.min(w, h) * 0.5;
    const rds = generateRds({
      width: w,
      height: h,
      disparity: 7,
      density: 0.05,
      mask: eMask(w / 2, h / 2, size, size / 5, 0),
      rng,
    });
    eyes.clear();
    const p = eyes.painter();
    const o = eyeOffsets(7);
    for (const [eye, list] of [["left", rds.left], ["right", rds.right]] as const) {
      p.add(eye, o[eye], (ctx) => {
        ctx.beginPath();
        for (const d of list) {
          ctx.moveTo(d.x + 1.7, d.y);
          ctx.arc(d.x, d.y, 1.7, 0, Math.PI * 2);
        }
        ctx.fill();
      });
    }
    p.flush();
  },
};

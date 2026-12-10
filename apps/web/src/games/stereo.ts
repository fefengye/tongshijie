import { BOTH_COLOR, type DrawFn, type Painter } from "../core/anaglyph";
import { arcsecToPx, eyeOffsets } from "../core/optics";
import { fmtArcsec, stereoGrade } from "../core/format";
import { Staircase } from "../core/staircase";
import type { Dot } from "../core/rds";
import { circle, text, type Ctx } from "./draw";
import { offsetsFor, previous } from "./shared";
import { h } from "./dom";
import { LOAD_OPTION, type Game, type GameDef, type GameWorld, type ResultRow } from "./types";

const TRIALS = 14;
const PAUSE_AFTER = 0.7;

/** 立体视游戏的结算说明 */
export function stereoRows(m: Record<string, number>): ResultRow[] {
  const t = m.threshold;
  if (!t) {
    return [
      {
        label: "立体视锐",
        value: "未测出",
        note: "最大的视差也没看出深度。多半是还没融合，或有一只眼被抑制了：先练同时视和双眼融合，戴好眼镜再来。",
      },
    ];
  }
  return [
    {
      label: "立体视锐",
      value: fmtArcsec(t),
      note: `参考分级：${stereoGrade(t)}（60″ 以内良好，60–200″ 较粗）。数值受屏幕和距离影响，只用来和自己比较。`,
    },
  ];
}

/**
 * 量「最小深度差」的立体视游戏的结算说明。这几种玩法（图形找异、四格找凸、同层圆点）看着热闹，
 * 条件不够标准，不当作立体视锐，也不进大厅的那一个数
 */
export function depthRows(m: Record<string, number>): ResultRow[] {
  const t = m.threshold;
  if (!t) {
    return [
      {
        label: "最小深度差",
        value: "没看出来",
        note: "最大的深度差也没看出来。多半是还没融合，或有一只眼被抑制了：先练同时视和双眼融合，戴好眼镜再来。",
      },
    ];
  }
  return [
    {
      label: "最小深度差",
      value: fmtArcsec(t),
      note: "还能认出来的最小深度差，越小越细。数值受屏幕和距离影响，只用来和自己比较；它不是医院测的立体视锐。",
    },
    { label: "答对 / 一共", value: `${m.correct ?? 0} / ${m.trials ?? 0}` },
  ];
}

/** 把一串点画成实心小圆。(ox, oy) 是这一串点自己的原点在画面上的位置 */
export function dots(list: ReadonlyArray<Dot>, r: number, ox = 0, oy = 0): DrawFn {
  return (ctx) => {
    ctx.beginPath();
    for (const d of list) {
      const x = ox + d.x;
      const y = oy + d.y;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };
}

/**
 * 立体视游戏的公共骨架：作答、升降档、反馈停顿、结算。
 * 子类只管出题（nextTrial）和画面（paint）。
 */
export abstract class StereoGame implements Game {
  protected readonly world: GameWorld;
  protected readonly stair: Staircase;
  protected trial = 0;
  protected correct = 0;
  protected lastOk = true;
  protected reveal = 0;
  /** 画面是静态的：只在出了新题或给出反馈时重画，不必每帧都画 */
  protected dirty = true;
  private wrongStreak = 0;
  private undetected = false;
  private lock = 0;
  /** 第一题还没出，见 deal */
  private pending = true;

  constructor(world: GameWorld, id: string) {
    this.world = world;
    // 从上次成绩的上方起步，省掉一串太简单的题
    const prev = previous(id, "threshold");
    this.stair = new Staircase(prev ? Math.min(2000, prev * 1.6) : 800, 20, 2400);
  }

  onResize(): void {
    this.dirty = true;
  }

  protected abstract nextTrial(): void;
  /** 画当前这一题。reveal 为 true 表示正在展示上一题的答案 */
  protected abstract paint(p: Painter, reveal: boolean): void;

  /**
   * 出第一题。不在构造函数里出：子类带初值的字段（答案是哪个、朝哪边）要等构造函数回到子类里才赋值，
   * 在父类的构造函数里出的题会被那些初值盖掉，第一题就永远一样
   */
  private deal(): void {
    if (!this.pending) return;
    this.pending = false;
    this.nextTrial();
  }

  protected answer(ok: boolean, message: string): void {
    this.deal();
    if (this.lock > 0 || this.trial >= TRIALS) return;
    this.trial++;
    this.lastOk = ok;
    this.reveal = ok ? 0.35 : 1.4;
    this.lock = PAUSE_AFTER + this.reveal;
    const shell = this.world.shell;
    this.dirty = true;
    shell.note(ok);
    if (ok) {
      // 视差降了一档就是变难了
      if (this.stair.correct() === "down") shell.levelUp();
      this.correct++;
      this.wrongStreak = 0;
      shell.score += 10;
    } else {
      this.stair.wrong();
      this.wrongStreak++;
      shell.score = Math.max(0, shell.score - 5);
    }
    shell.toast(message, ok ? "ok" : "bad");
    shell.setHud({ info: `当前视差 ${fmtArcsec(this.stair.value)}` });
    if (this.stair.atMax && this.wrongStreak >= 3) {
      this.undetected = true;
      shell.toast("最大的视差也没看出深度，先去练同时视和融合", "bad");
    }
  }

  update(dt: number): void {
    this.deal();
    if (this.lock <= 0) return;
    this.lock -= dt;
    this.reveal = Math.max(0, this.reveal - dt);
    if (this.lock > 0) return;
    if (this.undetected || this.trial >= TRIALS) this.world.shell.finish();
    else {
      this.nextTrial();
      this.dirty = true;
    }
  }

  render(): void {
    this.deal();
    if (!this.dirty) return;
    this.dirty = false;
    const { eyes } = this.world;
    const p = eyes.painter();
    eyes.clear();
    this.paint(p, this.reveal > 0);
    p.flush();
  }

  metrics(): Record<string, number> {
    return {
      threshold: this.undetected ? 0 : Math.round(this.stair.threshold),
      correct: this.correct,
      trials: this.trial,
    };
  }
}

export function caption(p: Painter, w: number, title: string, sub: string): void {
  p.add("both", 0, (ctx) => {
    text(ctx, title, w / 2, 54, 24);
    text(ctx, sub, w / 2, 88, 16, "center", 400);
  });
}

/** 标出正确答案：答对时是细环，答错时用白字说明 */
export function markAnswer(p: Painter, x: number, y: number, r: number, ok: boolean, label: string): void {
  p.add("both", 0, (ctx) => {
    ctx.strokeStyle = BOTH_COLOR;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    circle(ctx, x, y, r);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!ok) text(ctx, label, x, y + r + 30, 20);
  });
}

// ---------- 挑出近球 ----------

class NearBalls extends StereoGame {
  private near = 0;

  constructor(world: GameWorld) {
    super(world, "near-balls");
  }

  protected nextTrial(): void {
    this.near = this.world.rng.int(0, 3);
  }

  private xs(): number[] {
    const { w } = this.world;
    const gap = Math.min(w / 5, 190);
    return [0, 1, 2, 3].map((i) => w / 2 + (i - 1.5) * gap);
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w, h, geometry } = this.world;
    const d = arcsecToPx(this.stair.value, geometry);
    const xs = this.xs();
    const y = h / 2 + 10;
    const r = Math.min(38, h * 0.09);
    for (let i = 0; i < 4; i++) {
      const o = offsetsFor(this.world, i === this.near ? d : 0);
      const draw = (ctx: Ctx) => {
        circle(ctx, xs[i], y, r);
        ctx.fill();
        // 内圈刻纹挖空：同一个图层里描边和填充同色，画了也看不见
        ctx.globalCompositeOperation = "destination-out";
        circle(ctx, xs[i], y, r * 0.6);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalCompositeOperation = "source-over";
      };
      p.add("left", o.left, draw);
      p.add("right", o.right, draw);
    }
    caption(p, w, "点出离你最近的那个球", "四个球里有一个浮在其他球前面");
    if (reveal) markAnswer(p, xs[this.near], y, r + 14, this.lastOk, "这个最近");
  }

  onPointer(x: number): void {
    const xs = this.xs();
    let pick = -1;
    xs.forEach((cx, i) => {
      if (Math.abs(cx - x) < Math.min(this.world.w / 10, 95)) pick = i;
    });
    if (pick >= 0) this.answer(pick === this.near, pick === this.near ? "对，它最近" : "不是这个");
  }

  onKey(key: string): void {
    const n = Number(key);
    if (n >= 1 && n <= 4) this.answer(n - 1 === this.near, n - 1 === this.near ? "对，它最近" : "不是这个");
  }
}

export const nearBalls: GameDef = {
  id: "near-balls",
  category: "stereo",
  name: "挑出近球",
  en: "Nearest Ball",
  blurb: "四个球里有一个浮在前面，靠融合后的深度感把它点出来。视差随着你的表现自动变小。",
  how: [
    "戴上眼镜，放松地看屏幕，四个球会合成一排。",
    "其中只有一个比别的更近（朝你浮出来），点它，或按对应的数字键 1–4。",
    "答对两次视差变小，变难；答错就变大。最后给出你的立体视锐。",
  ],
  tip: {
    exo: "加上集合负荷后，要在多向内集合的状态下判断深度，这正是外隐斜最需要练的组合。",
    eso: "不加集合负荷，专心判断深度就好。",
    unset: "可以加一点集合负荷，在向内集合的状态下判断深度。还不确定自己是哪一种隐斜时，先保持不加。",
  },
  controls: "点击离你最近的球，或按 1–4",
  seconds: 100,
  difficulty: "intermediate",
  classic: true,
  options: [LOAD_OPTION],
  result: stereoRows,
  create: (world) => new NearBalls(world),
  preview(eyes, w, h, rng) {
    eyes.clear();
    const p = eyes.painter();
    const gap = w / 5;
    const near = rng.int(0, 3);
    const r = Math.min(w, h) * 0.075;
    for (let i = 0; i < 4; i++) {
      const o = eyeOffsets(i === near ? Math.min(w, h) * 0.07 : 0);
      const draw = (ctx: Ctx) => {
        circle(ctx, w / 2 + (i - 1.5) * gap, h / 2, r);
        ctx.fill();
      };
      p.add("left", o.left, draw);
      p.add("right", o.right, draw);
    }
    p.flush();
  },
};

// ---------- 圆环远近 ----------

class RingDepth extends StereoGame {
  private sign = 1;

  constructor(world: GameWorld) {
    super(world, "ring-depth");
    const btn = (label: string, key: string, near: boolean) =>
      h(
        "button",
        {
          class: "key-btn",
          type: "button",
          onclick: () => this.choose(near),
        },
        h("kbd", null, key),
        label,
      );
    world.shell.controls.append(btn("近（浮在前面）", "↑", true), btn("远（凹在后面）", "↓", false));
  }

  protected nextTrial(): void {
    this.sign = this.world.rng.int(0, 1) === 0 ? 1 : -1;
  }

  private choose(near: boolean): void {
    const ok = near === (this.sign === 1);
    this.answer(ok, ok ? "对" : `不对，圆环在${this.sign === 1 ? "前" : "后"}面`);
  }

  private side(): number {
    return Math.max(170, Math.min(300, Math.min(this.world.w, this.world.h) * 0.52));
  }

  protected paint(p: Painter, reveal: boolean): void {
    const { w, h, geometry } = this.world;
    const side = this.side();
    const cx = w / 2;
    const cy = h / 2 + 10;
    // 答错时用很大的视差把正确答案演示一遍
    const arcsec = reveal && !this.lastOk ? 2400 : this.stair.value;
    const o = offsetsFor(this.world, arcsecToPx(arcsec, geometry) * this.sign);
    const of = offsetsFor(this.world);
    const frame = (ctx: Ctx) => {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 6;
      ctx.strokeRect(cx - side / 2, cy - side / 2, side, side);
    };
    const ring = (ctx: Ctx) => {
      circle(ctx, cx, cy, side * 0.3);
      ctx.lineWidth = 10;
      ctx.stroke();
    };
    p.add("left", of.left, frame);
    p.add("right", of.right, frame);
    p.add("left", o.left, ring);
    p.add("right", o.right, ring);
    caption(p, w, "圆环在方框的前面还是后面？", "↑ 近（浮起来）   ↓ 远（凹进去）");
    if (reveal && !this.lastOk) {
      p.add("both", 0, (ctx) => text(ctx, this.sign === 1 ? "在前" : "在后", cx, cy, 30));
    }
  }

  onKey(key: string): void {
    if (key === "ArrowUp") this.choose(true);
    if (key === "ArrowDown") this.choose(false);
  }
}

export const ringDepth: GameDef = {
  id: "ring-depth",
  category: "stereo",
  name: "圆环远近",
  en: "Ring In Or Out",
  blurb: "判断圆环相对方框的深度：浮在前面还是凹在后面。",
  how: [
    "戴上眼镜，让方框和圆环保持单一清晰。",
    "感受圆环相对方框的深度：浮在前面按 ↑，凹在后面按 ↓。",
    "答错时会用很大的视差演示一次正确答案，记住那种感觉。",
  ],
  controls: "↑ 近（浮起来）    ↓ 远（凹进去）",
  seconds: 100,
  difficulty: "beginner",
  classic: true,
  options: [LOAD_OPTION],
  result: stereoRows,
  create: (world) => new RingDepth(world),
  preview(eyes, w, h) {
    eyes.clear();
    const p = eyes.painter();
    // 卡片会把预览图的上下裁掉一截（最宽的版面上 350 里只露出中间的 187），方框得整个留在中间那一条里
    const side = Math.min(w * 0.6, h * 0.5);
    const o = eyeOffsets(9);
    const frame = (ctx: Ctx) => {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(2, side / 45);
      ctx.strokeRect(w / 2 - side / 2, h / 2 - side / 2, side, side);
    };
    const ring = (ctx: Ctx) => {
      circle(ctx, w / 2, h / 2, side * 0.3);
      ctx.lineWidth = Math.max(3, side / 29);
      ctx.stroke();
    };
    p.add("left", 0, frame);
    p.add("right", 0, frame);
    p.add("left", o.left, ring);
    p.add("right", o.right, ring);
    p.flush();
  },
};

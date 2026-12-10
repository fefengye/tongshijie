import { PHORIA_NAMES } from "@eye/shared";
import { type Anaglyph, type Painter } from "../core/anaglyph";
import { fmtAmount, fmtClock } from "../core/format";
import type { PhoriaChoice } from "../core/phoria";
import { demandToPx, eyeOffsets } from "../core/optics";
import { circle, text, type Ctx } from "./draw";
import { previous } from "./shared";
import { isFocusSide, sideName } from "./tips";
import type { Game, GameDef, GameWorld, ResultRow } from "./types";

/** 每秒拉开多少棱镜度 */
const RATE = 1.2;
const BO_CAP = 30;
const BI_CAP = 20;
const PASSES = 2;
/** 测量阶段最多用这么久，到点就用已有结果进入训练 */
const MEASURE_BUDGET = 100;
/** 训练阶段一个"拉近 + 推远"来回的秒数 */
const CYCLE = 22;

type Dir = "bo" | "bi";
type Stage = "intro" | "ramp" | "rest" | "train";

const capOf = (dir: Dir) => (dir === "bo" ? BO_CAP : BI_CAP);

class VergenceGame implements Game {
  private stage: Stage = "intro";
  private dir: Dir = "bo";
  private pass = 0;
  private demand = 0;
  /** 这一趟按住期间到达过的最大值 */
  private peak = 0;
  private idle = 0;
  private rest = 0;
  private next: Stage = "intro";
  private readonly sums = { bo: 0, bi: 0 };
  private readonly counts = { bo: 0, bi: 0 };
  private readonly limits = { bo: 0, bi: 0 };
  private readonly amp = { bo: 0, bi: 0 };
  private trainTime = 0;
  private holdTotal = 0;
  private readonly last = { bo: previous("vergence-range", "bo") ?? 0, bi: previous("vergence-range", "bi") ?? 0 };

  constructor(private readonly world: GameWorld) {}

  onHold(held: boolean): void {
    if (held && this.stage === "intro") {
      this.stage = "ramp";
      this.peak = 0;
      this.demand = 0;
    } else if (!held && this.stage === "ramp") {
      this.recordPass();
    }
  }

  /** 结束这一趟：记下峰值，短暂休息后决定下一步 */
  private recordPass(): void {
    if (this.peak > 0.5) {
      this.sums[this.dir] += this.peak;
      this.counts[this.dir]++;
    }
    this.pass++;
    this.stage = "rest";
    this.rest = 1.6;
    const dir = this.dir;
    if (this.pass < PASSES) {
      this.next = "intro";
    } else {
      this.limits[dir] = this.counts[dir] ? this.sums[dir] / this.counts[dir] : 0;
      if (dir === "bo") {
        this.dir = "bi";
        this.pass = 0;
        this.next = "intro";
      } else {
        this.next = "train";
      }
    }
  }

  private enterTrain(): void {
    // 没测出来就用上次的，再没有就用保守的默认值
    const pick = (dir: Dir, fallback: number) => this.limits[dir] || this.last[dir] || fallback;
    this.amp.bo = pick("bo", 8) * 0.85;
    this.amp.bi = pick("bi", 5) * 0.85;
    this.stage = "train";
    this.trainTime = 0;
    this.demand = 0;
    const shell = this.world.shell;
    shell.toast(`清晰单视范围：集合 ${fmtAmount(this.limits.bo || this.amp.bo / 0.85, 0)}，散开 ${fmtAmount(this.limits.bi || this.amp.bi / 0.85, 0)}`, "info");
    shell.setHint("跟着画面拉近推远，保持单一清晰就按住");
  }

  update(dt: number): void {
    const shell = this.world.shell;
    const dir = this.dir;
    switch (this.stage) {
      case "intro":
        this.idle += dt;
        this.demand *= Math.max(0, 1 - 5 * dt);
        if (this.idle > 15) this.recordPass(); // 一直没按：这趟跳过
        break;
      case "ramp": {
        const sign = dir === "bo" ? 1 : -1;
        this.demand = sign * Math.min(capOf(dir), Math.abs(this.demand) + RATE * dt);
        this.peak = Math.max(this.peak, Math.abs(this.demand));
        if (Math.abs(this.demand) >= capOf(dir)) this.recordPass();
        break;
      }
      case "rest":
        this.rest -= dt;
        this.demand *= Math.max(0, 1 - 5 * dt);
        if (this.rest <= 0) {
          if (this.next === "train") this.enterTrain();
          else {
            this.stage = "intro";
            this.idle = 0;
          }
        }
        break;
      case "train": {
        this.trainTime += dt;
        const half = CYCLE / 2;
        const t = this.trainTime % CYCLE;
        // 先拉近（集合），再推远（散开），用 sin² 做平滑的来回
        this.demand = t < half ? this.amp.bo * Math.sin((Math.PI * t) / half) ** 2 : -this.amp.bi * Math.sin((Math.PI * (t - half)) / half) ** 2;
        if (shell.isHeld) {
          this.holdTotal += dt;
          shell.score += 10 * dt;
        }
        break;
      }
    }
    if (this.stage !== "train" && shell.secondsPlayed > MEASURE_BUDGET) {
      this.limits.bo = this.counts.bo ? this.sums.bo / this.counts.bo : 0;
      this.limits.bi = this.counts.bi ? this.sums.bi / this.counts.bi : 0;
      this.enterTrain();
    }
    shell.setHud({ info: this.demand === 0 ? "" : `${this.demand > 0 ? "集合 " : "散开 "}${fmtAmount(this.demand, 0)}` });
  }

  private prompt(): [string, string] {
    const attempt = `第 ${this.pass + 1} 次，共 ${PASSES} 次`;
    switch (this.stage) {
      case "intro":
        return this.dir === "bo"
          ? ["测量集合方向：按住 = 画面单一清晰", `${attempt}。画面变模糊或重影时松开`]
          : ["测量散开方向：按住 = 画面单一清晰", `${attempt}。画面变模糊或重影时松开`];
      case "ramp":
        return ["画面在慢慢拉近或推远", "保持单一清晰就继续按住，模糊或重影就松开"];
      case "rest":
        return [this.peak > 0.5 ? `这一趟到了 ${fmtAmount(this.peak)}` : "这一趟跳过了", "稍作休息，准备下一趟"];
      default:
        return ["训练：跟着画面拉近推远", "画面单一清晰时按住，尽量一直跟住它"];
    }
  }

  render(): void {
    const { eyes, w, h, geometry } = this.world;
    const o = eyeOffsets(demandToPx(this.demand, geometry));
    // 近大远小：给深度感多一个线索。只是视觉辅助，不参与任何计算
    const base = Math.max(0.55, Math.min(1.1, Math.min(w / 760, h / 560)));
    const k = base * (1 + 0.12 * Math.max(-1, Math.min(1, this.demand / 15)));
    const cx = w / 2;
    const cy = h / 2 + 10;
    const p = eyes.painter();
    eyes.clear();
    const local = (fn: (ctx: Ctx) => void) => (ctx: Ctx) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      fn(ctx);
      ctx.restore();
    };
    const rings = (ctx: Ctx) => {
      ctx.lineWidth = 7;
      for (const r of [170, 124, 78]) {
        circle(ctx, 0, 0, r);
        ctx.stroke();
      }
      circle(ctx, 0, 0, 7);
      ctx.fill();
    };
    // 中间两行数字各给一只眼看：少了一行，就说明那只眼此刻没在看。放在最外圈之外，不压环
    p.add("left", o.left, local((ctx) => text(ctx, "1 2 3", 0, -212, 34)));
    p.add("right", o.right, local((ctx) => text(ctx, "4 5 6", 0, 212, 34)));
    p.add("left", o.left, local(rings));
    p.add("right", o.right, local(rings));

    const [title, sub] = this.prompt();
    p.add("both", 0, (ctx) => {
      text(ctx, title, cx, 50, 23);
      text(ctx, sub, cx, 84, 16, "center", 400);
      if (this.world.shell.isHeld) {
        circle(ctx, w - 34, 34, 8);
        ctx.fill();
      }
      if (this.stage === "train") {
        // 底部的深度标尺：中间是屏幕，右边集合，左边散开
        const barW = Math.min(420, w * 0.6);
        const x0 = cx - (barW * BI_CAP) / (BO_CAP + BI_CAP);
        const y = h - 44;
        const at = (d: number) => x0 + (barW * (d + BI_CAP)) / (BO_CAP + BI_CAP);
        ctx.globalAlpha = 0.3;
        ctx.fillRect(x0, y, barW, 4);
        ctx.globalAlpha = 0.8;
        ctx.fillRect(at(0) - 1, y - 6, 2, 16);
        ctx.globalAlpha = 0.5;
        ctx.fillRect(at(this.amp.bo) - 1, y - 4, 2, 12);
        ctx.fillRect(at(-this.amp.bi) - 1, y - 4, 2, 12);
        ctx.globalAlpha = 1;
        circle(ctx, at(this.demand), y + 2, 7);
        ctx.fill();
        text(ctx, "散开", x0, y - 14, 13, "left", 400);
        text(ctx, "集合", x0 + barW, y - 14, 13, "right", 400);
      }
    });
    p.flush();
  }

  metrics(): Record<string, number> {
    return { bo: Math.round(this.limits.bo), bi: Math.round(this.limits.bi), holdSeconds: Math.round(this.holdTotal) };
  }
}

const result = (m: Record<string, number>, phoria: PhoriaChoice): ResultRow[] => {
  const bo = m.bo ?? 0;
  const bi = m.bi ?? 0;
  const focus =
    phoria === "unset"
      ? "重点看两侧的范围有没有变大。"
      : `${PHORIA_NAMES[phoria]}重点看${sideName(isFocusSide("converge", phoria) ? "converge" : "diverge")}一侧有没有变大。`;
  return [
    {
      label: "清晰单视范围",
      value: `散开 ${fmtAmount(bi, 0)} ～ 集合 ${fmtAmount(bo, 0)}`,
      note: !bo && !bi
        ? "这次没有完成测量。下次开始后先按住，画面模糊或重影时再松开。"
        : `这是画面开始模糊时的临界值（模糊点），不是医院测的破裂点，只能和自己比较。${focus}`,
    },
    { label: "训练阶段融合时间", value: fmtClock(m.holdSeconds ?? 0) },
  ];
};

function preview(eyes: Anaglyph, w: number, h: number): void {
  eyes.clear();
  const p: Painter = eyes.painter();
  const o = eyeOffsets(8);
  const k = Math.min(w, h) / 380;
  const rings = (ctx: Ctx) => {
    ctx.translate(w / 2, h / 2);
    ctx.scale(k, k);
    ctx.lineWidth = 6;
    for (const r of [160, 116, 72]) {
      circle(ctx, 0, 0, r);
      ctx.stroke();
    }
  };
  p.add("left", o.left, rings);
  p.add("right", o.right, rings);
  p.flush();
}

export const vergenceRange: GameDef = {
  id: "vergence-range",
  category: "fusion",
  name: "拉近推远",
  en: "Smooth Vergence",
  blurb: "先测出你能保持清晰单一的融像范围，再让画面在范围内来回拉近推远，跟着练平滑融像。",
  how: [
    "戴上眼镜，让同心圆保持单一清晰。中间有两行数字，应该两行都看得见。",
    "测量：按住「按住」或空格，画面会慢慢拉近。保持不住（模糊或重影）时松开。集合、散开方向各测两次。",
    "训练：画面在刚测出的范围内来回拉近推远，能保持单一清晰就一直按住。",
  ],
  tip: {
    exo: "外隐斜先看测量结果里集合一侧的数值。训练阶段两边都会练，但集合方向的进步最值得追。",
    eso: "内隐斜先看测量结果里散开一侧的数值。训练阶段两边都会练，但散开方向的进步最值得追。",
    unset: "先看测量结果，记住自己清晰单一的范围。训练阶段两个方向都会练。",
  },
  controls: "按住按钮或空格 = 画面单一清晰；模糊或重影时松开",
  seconds: 210,
  difficulty: "advanced",
  side: "mixed",
  hold: true,
  classic: true,
  result,
  create: (world) => new VergenceGame(world),
  preview,
};

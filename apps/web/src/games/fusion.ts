import { PHORIA_NAMES } from "@eye/shared";
import { BOTH_COLOR, type Anaglyph, type Painter } from "../core/anaglyph";
import { fmtAmount, fmtClock, fmtDelta } from "../core/format";
import type { PhoriaChoice } from "../core/phoria";
import { demandToPx, eyeOffsets } from "../core/optics";
import type { Eye } from "../core/settings";
import { h, inputRange } from "./dom";
import { catFace, puppyFace, text, type Ctx } from "./draw";
import { previous } from "./shared";
import { isFocusSide, sideName, type Side } from "./tips";
import type { Game, GameDef, GameWorld, ResultRow } from "./types";

/** 保持多久算"拿下"这一档 */
const HOLD_NEEDED = 5;
const HOLD_HINT = "按住 = 画面单一清晰。出现数字就按出来";

type Part = "outline" | "features";
type Animal = "cat" | "puppy";
type Mode = "manual" | "hold";

interface Style {
  id: string;
  /** +1 集合（交叉视差），-1 散开（非交叉视差） */
  sign: 1 | -1;
  mode: Mode;
  maxAmount: number;
  animal: Animal;
  /** 画面顶部的操作提示 */
  verb: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const faceOf = (animal: Animal) => (animal === "cat" ? catFace : puppyFace);
/** 猫：轮廓给左眼；狗：轮廓给右眼。两只眼都轮到画"主体" */
const partsOf = (animal: Animal): [Part, Part] => (animal === "cat" ? ["outline", "features"] : ["features", "outline"]);

class FusionGame implements Game {
  private amount: number;
  private best = 0;
  private holdTime = 0;
  private totalHold = 0;
  private check: { eye: Eye; digit: number; left: number } | null = null;
  private checkIn = 6;
  private passed = 0;
  private slider: HTMLInputElement | null = null;
  private digitButtons: HTMLButtonElement[] = [];
  private scale = 1;
  private readonly parts: [Part, Part];

  constructor(
    private readonly world: GameWorld,
    private readonly style: Style,
  ) {
    this.parts = partsOf(style.animal);
    this.onResize(world.w, world.h);
    if (style.mode === "manual") {
      this.amount = 6;
      this.slider = inputRange("range wide", { min: 0, max: style.maxAmount, step: 1, value: 6 });
      this.slider.addEventListener("input", () => {
        this.amount = Number(this.slider?.value ?? 0);
        this.holdTime = 0;
      });
      world.shell.controls.append(h("span", { class: "ctl-label" }, "分离量"), this.slider);
    } else {
      const prev = previous(style.id, "peak");
      this.amount = prev ? clamp(prev * 0.4, 3, 10) : 4;
      this.digitButtons = [1, 2, 3, 4].map((n) => {
        const btn = h(
          "button",
          { class: "key-btn", type: "button", disabled: true, onclick: () => this.choose(n) },
          h("kbd", null, String(n)),
        );
        world.shell.controls.append(btn);
        return btn;
      });
    }
  }

  onResize(w: number, h: number): void {
    this.scale = clamp(Math.min(w, h) / 640, 0.55, 1.2);
  }

  onHold(held: boolean): void {
    if (!held) this.holdTime = 0;
  }

  onKey(key: string): void {
    const n = Number(key);
    if (this.style.mode === "hold" && n >= 1 && n <= 4) return this.choose(n);
    if (this.style.mode === "manual" && (key === "ArrowRight" || key === "ArrowLeft")) {
      const next = clamp(Math.round(this.amount) + (key === "ArrowRight" ? 1 : -1), 0, this.style.maxAmount);
      if (this.slider) this.slider.value = String(next);
      this.amount = next;
      this.holdTime = 0;
    }
  }

  update(dt: number): void {
    const { shell } = this.world;
    const { mode } = this.style;
    if (shell.isHeld) {
      this.holdTime += dt;
      this.totalHold += dt;
      if (mode === "hold") this.amount = Math.min(this.style.maxAmount, this.amount + 0.5 * dt);
      if (this.holdTime >= HOLD_NEEDED && this.amount > this.best) {
        this.best = this.amount;
        if (mode === "manual") shell.toast(`在 ${fmtAmount(this.amount, 0)} 保持了 5 秒，可以继续加大`, "ok");
      }
    } else {
      this.holdTime = 0;
      if (mode === "hold") this.amount = Math.max(2, this.amount - 1.5 * dt);
    }
    if (mode === "hold") this.updateCheck(dt);
    shell.setHud({ score: Math.round(this.best * 10 + this.passed * 5), info: fmtDelta(this.style.sign * this.amount) });
  }

  /** 偶尔在一只眼的图层里放个数字，答出来才能证明这只眼没被抑制 */
  private updateCheck(dt: number): void {
    if (this.check) {
      this.check.left -= dt;
      if (this.check.left <= 0) this.failCheck("时间到了，没看到数字？这只眼可能被抑制了");
    } else if (this.world.shell.isHeld) {
      this.checkIn -= dt;
      if (this.checkIn <= 0) {
        this.check = {
          eye: this.world.rng.int(0, 1) === 0 ? "left" : "right",
          digit: this.world.rng.int(1, 4),
          left: 4,
        };
        for (const b of this.digitButtons) b.disabled = false;
        this.world.shell.setHint("动物旁边出现了一个数字：是几？按 1–4");
      }
    }
  }

  private choose(n: number): void {
    const c = this.check;
    if (!c) return;
    if (n === c.digit) {
      this.endCheck();
      this.world.shell.note(true);
      this.passed++;
      this.checkIn = this.world.rng.range(8, 13);
      this.world.shell.toast("对，两只眼都在看", "ok");
    } else {
      this.failCheck("看错了，确认两只眼的画面都在");
    }
  }

  /** 没答出来（时间到了）和答错都走这里，各算答错一次 */
  private failCheck(message: string): void {
    this.endCheck();
    this.world.shell.note(false);
    this.checkIn = 6;
    this.amount = Math.max(2, this.amount - 5);
    this.holdTime = 0;
    this.world.shell.toast(message, "bad");
  }

  private endCheck(): void {
    this.check = null;
    for (const b of this.digitButtons) b.disabled = true;
    this.world.shell.setHint(HOLD_HINT);
  }

  render(): void {
    const { eyes, w, h, geometry } = this.world;
    const o = eyeOffsets(this.style.sign * demandToPx(this.amount, geometry));
    const k = this.scale;
    const face = faceOf(this.style.animal);
    const p = eyes.painter();
    eyes.clear();
    const part = (which: Part) => (ctx: Ctx) => {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(k, k);
      face(ctx, which, 8);
      ctx.restore();
    };
    p.add("left", o.left, part(this.parts[0]));
    p.add("right", o.right, part(this.parts[1]));

    // 外圈的进度弧：走满一圈 = 保持 5 秒
    const frac = Math.min(1, this.holdTime / HOLD_NEEDED);
    p.add("both", 0, (ctx) => {
      ctx.strokeStyle = BOTH_COLOR;
      ctx.globalAlpha = frac >= 1 ? 0.95 : 0.4;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 215 * k, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      text(ctx, this.style.verb, w / 2, 48, 22);
    });
    if (this.check) {
      const digit = String(this.check.digit);
      p.add(this.check.eye, o[this.check.eye], (ctx) => text(ctx, digit, w / 2 + 165 * k, h / 2 - 150 * k, 60));
    }
    p.flush();
  }

  metrics(): Record<string, number> {
    return { peak: this.best, holdSeconds: this.totalHold, checks: this.passed };
  }
}

/** 结算里「保持」那一行的说明：这一侧是重点就鼓励往外推，不是就只求维持。集合点阵、散开点阵也用它 */
export function sideNote(side: Side, phoria: PhoriaChoice): string {
  if (phoria === "unset") return "重点看这个数：清晰单一的范围在变大，就是进步。不要靠眯眼或歪头硬撑。";
  const name = PHORIA_NAMES[phoria];
  return isFocusSide(side, phoria)
    ? `${name}重点看这个数：清晰单一的范围在变大，就是进步。不要靠眯眼或歪头硬撑。`
    : `${name}的${sideName(side)}方向一般不弱，能维持住就行，不必追求更大的量。`;
}

function rows(sign: 1 | -1, mode: Mode) {
  return (m: Record<string, number>, phoria: PhoriaChoice): ResultRow[] => {
    const side: Side = sign > 0 ? "converge" : "diverge";
    const out: ResultRow[] = [
      {
        label: `${sideName(side)}保持`,
        value: fmtAmount(m.peak ?? 0),
        note: sideNote(side, phoria),
      },
      { label: "累计融合时间", value: fmtClock(m.holdSeconds ?? 0) },
    ];
    if (mode === "hold") {
      out.push({
        label: "抑制检查",
        value: `${m.checks ?? 0} 次通过`,
        note: "数字只给一只眼看，答对说明两只眼都参与了这个强度的融合。",
      });
    }
    return out;
  };
}

function preview(animal: Animal, sign: 1 | -1) {
  return (eyes: Anaglyph, w: number, h: number) => {
    eyes.clear();
    const p: Painter = eyes.painter();
    const o = eyeOffsets((sign * Math.min(w, h) * 0.2));
    const face = faceOf(animal);
    const k = Math.min(w, h) / 330;
    const parts = partsOf(animal);
    const part = (which: Part) => (ctx: Ctx) => {
      ctx.translate(w / 2, h / 2);
      ctx.scale(k, k);
      face(ctx, which, 9);
    };
    p.add("left", o.left, part(parts[0]));
    p.add("right", o.right, part(parts[1]));
    p.flush();
  };
}

const CORE = "把清晰单一的范围一点点往外推。重影了就退回来，不硬撑。";

/** 开始前的训练提示：这一侧是重点就是「核心训练」，不是就只求维持 */
function sideTip(side: Side, phoria: PhoriaChoice): string {
  if (phoria === "unset") return `${side === "converge" ? "向内对眼" : "向外放松"}的训练：${CORE}`;
  const name = PHORIA_NAMES[phoria];
  return isFocusSide(side, phoria)
    ? `${name}的核心训练：${CORE}`
    : `${name}的${sideName(side)}方向通常不弱，维持即可。练到不舒服就停，不要追求更大的量。`;
}

/** 一个方向的训练提示，三种隐斜类型各一句。集合点阵、散开点阵也用它 */
export const tipsOf = (side: Side): GameDef["tip"] => ({ exo: sideTip(side, "exo"), eso: sideTip(side, "eso"), unset: sideTip(side, "unset") });
const HOLD_CONTROLS = "按住按钮或空格 = 画面单一清晰；出现数字按 1–4";
const MANUAL_CONTROLS = "← → 或滑块调分离量；按住按钮或空格保持融合 5 秒";

const styles = {
  holdConverge: { id: "hold-converge", sign: 1, mode: "hold", maxAmount: 30, animal: "cat", verb: "向内对眼，合成一张完整的猫脸" } as const satisfies Style,
  manualConverge: { id: "manual-converge", sign: 1, mode: "manual", maxAmount: 30, animal: "cat", verb: "向内对眼，合成一张完整的脸" } as const satisfies Style,
  holdDiverge: { id: "hold-diverge", sign: -1, mode: "hold", maxAmount: 20, animal: "puppy", verb: "放松看远，合成一只完整的小狗" } as const satisfies Style,
  manualDiverge: { id: "manual-diverge", sign: -1, mode: "manual", maxAmount: 20, animal: "puppy", verb: "放松看远，合成一只完整的小狗" } as const satisfies Style,
};

export const fusionGames: GameDef[] = [
  {
    id: "hold-converge",
    category: "fusion",
    name: "集合保持",
    en: "Convergence Hold",
    blurb: "猫脸的两部分分别给两只眼看。按住「按住」时分离量慢慢变大，你要一直把它合成一张脸。",
    how: [
      "猫脸的两部分分别给两只眼看：一只看轮廓和眼睛，另一只看鼻子、嘴和胡须。",
      "像看鼻尖一样向内对眼，先让它们在中间合成一张完整的猫脸。",
      "画面单一清晰时按住「按住」或空格，分离量会慢慢变大，你要跟着保持融合。松开就会退回来。",
      "偶尔会出现一个数字，按出它来，证明两只眼都在看。",
    ],
    tip: tipsOf("converge"),
    controls: HOLD_CONTROLS,
    seconds: 180,
    difficulty: "beginner",
    side: "converge",
    hold: true,
    classic: true,
    result: rows(1, "hold"),
    create: (world) => new FusionGame(world, { ...styles.holdConverge }),
    preview: preview("cat", 1),
  },
  {
    id: "manual-converge",
    category: "fusion",
    name: "手动集合",
    en: "Manual Convergence",
    blurb: "自己用滑块加大两个半张脸的分离量，找到还能合成一张脸的极限。",
    how: [
      "两个半张猫脸分别给两只眼看：像看鼻尖一样向内对眼，让它们在中间合成一张完整的脸。",
      "用滑块或 ← → 调分离量。在当前分离量下按住并保持融合 5 秒，就算拿下这一档。",
      "一点点加大，找到自己的极限。中间那张脸会显得更近、更小，这是正常的。",
    ],
    tip: tipsOf("converge"),
    controls: MANUAL_CONTROLS,
    seconds: 150,
    difficulty: "intermediate",
    side: "converge",
    hold: true,
    result: rows(1, "manual"),
    create: (world) => new FusionGame(world, { ...styles.manualConverge }),
    preview: preview("cat", 1),
  },
  {
    id: "hold-diverge",
    category: "fusion",
    name: "散开保持",
    en: "Divergence Hold",
    blurb: "小狗的两部分分别给两只眼看。放松看远，按住时分离量慢慢变大，你要一直把它合成一只。",
    how: [
      "小狗的两部分分别给两只眼看：一只看头和眼睛，另一只看鼻子、嘴和舌头。",
      "像看远处一样放松，让它们在中间合成一只完整的小狗（会觉得更远、更大）。",
      "画面单一清晰时按住「按住」或空格，分离量会慢慢变大，你要跟着保持融合。",
      "偶尔会出现一个数字，按出它来，证明两只眼都在看。",
    ],
    tip: tipsOf("diverge"),
    controls: HOLD_CONTROLS,
    seconds: 150,
    difficulty: "intermediate",
    side: "diverge",
    hold: true,
    result: rows(-1, "hold"),
    create: (world) => new FusionGame(world, { ...styles.holdDiverge }),
    preview: preview("puppy", -1),
  },
  {
    id: "manual-diverge",
    category: "fusion",
    name: "手动散开",
    en: "Manual Divergence",
    blurb: "自己用滑块加大分离量，找到还能把两个半张小狗合成一只的极限。",
    how: [
      "两个半张小狗分别给两只眼看：像看远处一样放松，让它们在中间合成一只完整的小狗。",
      "用滑块或 ← → 调分离量。在当前分离量下按住并保持融合 5 秒，就算拿下这一档。",
      "中间那只小狗会显得更远、更大，这是正常的。",
    ],
    tip: tipsOf("diverge"),
    controls: MANUAL_CONTROLS,
    seconds: 150,
    difficulty: "advanced",
    side: "diverge",
    hold: true,
    result: rows(-1, "manual"),
    create: (world) => new FusionGame(world, { ...styles.manualDiverge }),
    preview: preview("puppy", -1),
  },
];

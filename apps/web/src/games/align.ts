import { BOTH_COLOR, type Painter } from "../core/anaglyph";
import { fmtAmount } from "../core/format";
import type { Eye } from "../core/settings";
import { demandToPx, eyeOffsets, pxToDemand } from "../core/optics";
import type { PhoriaChoice } from "../core/phoria";
import { keyEye, eyeName, otherEye } from "./eyes";
import { h, inputRange } from "./dom";
import { circle, text, type Ctx } from "./draw";
import { sideNote } from "./fusion";
import { caption } from "./stereo";
import { previous } from "./shared";
import { isFocusSide, SIGN, sideName, type Side } from "./tips";
import type { Game, GameDef, GameWorld, ResultRow } from "./types";

const ID = "ring-align";
/** 最小的分离量（棱镜度）；集合能到的比散开大 */
const MIN = 4;
const MAX: Record<Side, number> = { converge: 24, diverge: 16 };
/** 对准一次加多少、没对上退多少 */
const STEP = 2;
/** 滑块拖到几成以上才算到了头 */
const REACHED = 0.9;
/** 到了头以后按住多久算对准 */
const HOLD_NEEDED = 2;
/** 一题最多用多久，到点还没对上就退一档 */
const TRIAL_TIME = 25;
/** 方框的边长（画面够大的时候） */
const SIDE = 300;
const SIDES: readonly Side[] = ["converge", "diverge"];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 一样东西画在哪只眼的图层里、横向挪开多少 */
export interface Placed {
  eye: Eye;
  dx: number;
}

/**
 * 方框和圆环各画在哪只眼的图层里、挪开多少。分离量对称分给两只眼，对准以后合起来的图正好在画面正中。
 * 分离量是正的（集合）时，不管圆环画给哪只眼，左眼图层里的东西都在右眼图层里东西的右边：
 * 这是交叉视差，要向内对眼才对得齐；负的（散开）反过来
 */
export function ringParts(sepPx: number, ringEye: Eye): { frame: Placed; ring: Placed } {
  const o = eyeOffsets(sepPx);
  const frameEye = otherEye(ringEye);
  return { frame: { eye: frameEye, dx: o[frameEye] }, ring: { eye: ringEye, dx: o[ringEye] } };
}

/** 线的粗细跟着方框的大小走：游戏里 300 的时候是 6 和 10，卡片的小图上相应变细 */
function frameAt(cx: number, cy: number, side: number) {
  return (ctx: Ctx) => {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(2, side / 50);
    ctx.strokeRect(cx - side / 2, cy - side / 2, side, side);
  };
}

function ringAt(cx: number, cy: number, side: number) {
  return (ctx: Ctx) => {
    circle(ctx, cx, cy, side * 0.3);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(3, side / 30);
    ctx.stroke();
  };
}

export class AlignGame implements Game {
  /** 两个方向各自的分离量（棱镜度）。对准了加一档，没对上退一档 */
  private readonly level: Record<Side, number>;
  /** 两个方向各自对准过的最大分离量 */
  private readonly peak: Record<Side, number> = { converge: 0, diverge: 0 };
  /** 先练这一类人的重点那一侧，之后两个方向轮着来 */
  private readonly order: readonly [Side, Side];
  private round = 0;
  private side: Side;
  /** 圆环交给哪只眼看 */
  private ringEye: Eye;
  private aligned = 0;
  private missed = 0;
  private holdTime = 0;
  /** 这一题还剩多久 */
  private left = TRIAL_TIME;
  /** 对完一题停一下再出下一题 */
  private pause = 0;
  private lastOk = true;
  private readonly slider: HTMLInputElement;
  private scale = 1;
  private dirty = true;

  constructor(private readonly world: GameWorld) {
    // 从上次成绩的下面一点起步，省掉几道太容易的题
    const start = (side: Side) => {
      const prev = previous(ID, side);
      return clamp(Math.round(((prev ?? MIN) * 0.6) / STEP) * STEP, MIN, MAX[side]);
    };
    this.level = { converge: start("converge"), diverge: start("diverge") };
    this.order = isFocusSide("converge", world.phoria) ? ["converge", "diverge"] : ["diverge", "converge"];
    this.side = this.order[0];
    this.ringEye = keyEye(world.weakEye, 0);
    this.slider = inputRange("range wide", { min: 0, max: 100, step: 1, value: 0 });
    this.slider.addEventListener("input", () => {
      this.dirty = true;
    });
    world.shell.controls.append(h("span", { class: "ctl-label" }, "分离量"), this.slider);
    this.onResize(world.w, world.h);
    this.level[this.side] = Math.min(this.level[this.side], this.cap(this.side));
  }

  /** 这块画面放得下的最大分离量（棱镜度）：拖到头时错开的方框和圆环都还得整个留在画面里。
   *  画面窄（手机竖着）或者离得远，同样的棱镜度要错开更多像素，能到的量就小 */
  private cap(side: Side): number {
    const fit = pxToDemand(Math.max(0, this.world.w - SIDE * this.scale - 8), this.world.geometry);
    return clamp(Math.floor(fit / STEP) * STEP, MIN, MAX[side]);
  }

  /** 滑块拖到了几成 */
  private get frac(): number {
    return Number(this.slider.value) / 100;
  }

  /** 这一帧方框和圆环错开多少像素：滑块从 0 拖到头，错开的量从 0 涨到这一题的分离量 */
  private sep(): number {
    return SIGN[this.side] * demandToPx(this.level[this.side] * this.frac, this.world.geometry);
  }

  onResize(w: number, h: number): void {
    // 画面小（手机竖着）时方框跟着缩小，错开的两样东西才都留在画面里
    this.scale = clamp(Math.min(w / 760, h / 560), 0.5, 1);
    this.dirty = true;
  }

  onHold(): void {
    // 松开了就从头计时；还在按着但把滑块拖回去了，也在 update 里从头计时
    this.holdTime = 0;
    this.dirty = true;
  }

  onKey(key: string): void {
    // 焦点在滑块上时方向键直接调滑块，到不了这里
    if (this.pause > 0 || (key !== "ArrowRight" && key !== "ArrowLeft")) return;
    this.slider.value = String(clamp(Math.round(this.frac * 100) + (key === "ArrowRight" ? 5 : -5), 0, 100));
    this.dirty = true;
  }

  update(dt: number): void {
    const shell = this.world.shell;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.nextTrial();
    } else {
      // 滑块到了头、又按着「按住」，才一秒一秒攒；松开或者把滑块拖回去就作废
      if (shell.isHeld && this.frac >= REACHED) {
        this.holdTime += dt;
        if (this.holdTime >= HOLD_NEEDED) this.succeed();
      } else this.holdTime = 0;
      this.left -= dt;
      if (this.pause <= 0 && this.left <= 0) this.fail();
    }
    shell.setHud({
      level: `${sideName(this.side)} ${fmtAmount(this.level[this.side], 0)}`,
      info: `对准过 ${fmtAmount(this.peak[this.side], 0)}`,
    });
    this.dirty = true;
  }

  private succeed(): void {
    const shell = this.world.shell;
    const side = this.side;
    this.aligned++;
    this.peak[side] = Math.max(this.peak[side], this.level[side]);
    shell.note(true);
    shell.score += 10;
    const cap = this.cap(side);
    if (this.level[side] < cap) {
      this.level[side] = Math.min(cap, this.level[side] + STEP);
      shell.levelUp();
      shell.toast(`对，这一侧加到 ${fmtAmount(this.level[side], 0)}`, "ok");
    } else shell.toast("对，这一侧已经是最大的量了", "ok");
    this.endTrial(true);
  }

  private fail(): void {
    const shell = this.world.shell;
    const side = this.side;
    this.missed++;
    shell.note(false);
    shell.score = Math.max(0, shell.score - 5);
    const before = this.level[side];
    this.level[side] = Math.max(MIN, before - STEP);
    shell.toast(
      this.level[side] < before ? `时间到了，没对上。从 ${fmtAmount(before, 0)} 退到 ${fmtAmount(this.level[side], 0)}` : "时间到了，没对上",
      "bad",
    );
    this.endTrial(false);
  }

  private endTrial(ok: boolean): void {
    this.lastOk = ok;
    this.holdTime = 0;
    this.pause = ok ? 1.2 : 2;
    this.slider.disabled = true;
    this.dirty = true;
  }

  private nextTrial(): void {
    this.round++;
    this.side = this.order[this.round % 2];
    this.ringEye = keyEye(this.world.weakEye, this.round);
    this.level[this.side] = Math.min(this.level[this.side], this.cap(this.side));
    this.pause = 0;
    this.holdTime = 0;
    this.left = TRIAL_TIME;
    // 每一题都从没错开开始：眼睛从屏幕的深度平滑地跟到这一题的分离量
    this.slider.value = "0";
    this.slider.disabled = false;
    this.dirty = true;
  }

  /** 标题下面那一行：现在该做什么 */
  private sub(): string {
    if (this.pause > 0) return this.lastOk ? "对准了" : "没对上：方框和圆环都要看得见，少了一个就眨眨眼";
    if (this.frac < REACHED) return "把滑块慢慢拖到头，眼睛一直把圆环留在方框正中";
    return this.world.shell.isHeld ? "保持住……" : "圆环稳稳地在正中了？按住按钮或空格";
  }

  render(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const { eyes, w, h } = this.world;
    const cx = w / 2;
    const cy = h / 2 + 10;
    const side = SIDE * this.scale;
    const { frame, ring } = ringParts(this.sep(), this.ringEye);
    const p = eyes.painter();
    eyes.clear();
    p.add(frame.eye, frame.dx, frameAt(cx, cy, side));
    p.add(ring.eye, ring.dx, ringAt(cx, cy, side));

    // 方框外面的一圈弧：走满一圈 = 按住了 2 秒
    const frac = Math.min(1, this.holdTime / HOLD_NEEDED);
    p.add("both", 0, (ctx) => {
      ctx.strokeStyle = BOTH_COLOR;
      ctx.lineWidth = 3;
      ctx.globalAlpha = frac >= 1 ? 0.95 : 0.4;
      ctx.beginPath();
      ctx.arc(cx, cy, side * 0.8, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      // 这一题还剩多久：方框下面的一根线，越用越短
      if (this.pause <= 0) {
        ctx.fillStyle = BOTH_COLOR;
        ctx.globalAlpha = 0.6;
        ctx.fillRect(cx - side / 2, cy + side / 2 + 16, side * Math.min(1, this.left / TRIAL_TIME), 3);
      }
      ctx.globalAlpha = 1;
      text(ctx, `圆环给${eyeName(ring.eye)}看，方框给${eyeName(frame.eye)}看`, cx, cy + side / 2 + 44, 16, "center", 400);
    });
    caption(
      p,
      w,
      this.side === "converge" ? "向内对眼，把圆环对到方框正中" : "放松看远，把圆环对到方框正中",
      this.sub(),
    );
    p.flush();
  }

  metrics(): Record<string, number> {
    // peak 给卡片上的成绩用：取两边里较弱的一侧，只在一边对得更大时它不会变
    const played = SIDES.map((s) => this.peak[s]).filter((v) => v > 0);
    return {
      peak: played.length ? Math.min(...played) : 0,
      converge: this.peak.converge,
      diverge: this.peak.diverge,
      aligned: this.aligned,
      missed: this.missed,
    };
  }
}

const result = (m: Record<string, number>, phoria: PhoriaChoice): ResultRow[] => {
  const rows: ResultRow[] = SIDES.map((side) => ({
    label: `对准过的最大${sideName(side)}量`,
    value: m[side] ? fmtAmount(m[side]) : "没对上",
    note: sideNote(side, phoria),
  }));
  const missed = m.missed ?? 0;
  if (missed > (m.aligned ?? 0)) {
    rows.push({
      label: "没对上的次数",
      value: `${missed} 次`,
      note: "圆环在方框外面回不来：先把「集合保持」「散开保持」练稳一点再来。方框或圆环有一个看不到：那只眼的画面没参与，先去练同时视。",
    });
  }
  return rows;
};

export const ringAlign: GameDef = {
  id: ID,
  category: "fusion",
  name: "圆环对齐",
  en: "Ring Alignment",
  blurb: "方框和圆环分给两只眼看。拖着滑块让两者慢慢错开，眼睛跟着把圆环一直留在方框正中，到了头保持 2 秒。",
  how: [
    "方框只给一只眼看，圆环只给另一只眼看：两只眼都在看，圆环才套在方框正中。",
    "慢慢往右拖滑块，方框和圆环会一点点错开。眼睛跟着调整，让圆环一直留在方框正中。",
    "滑块过了 90、圆环稳稳地在正中时，按住「按住」或空格 2 秒，这一侧的分离量加大。",
    "向内对眼和放松看远一题一换。25 秒内没对上就退一档。",
  ],
  tip: {
    exo: "两个方向轮着来。重点看结算里集合那一侧的数：对准过的分离量在变大，就是进步。",
    eso: "两个方向轮着来。重点看结算里散开那一侧的数：对准过的分离量在变大，就是进步。",
    unset: "两个方向轮着来，两边都是重点：对准过的分离量在变大，就是进步。",
  },
  controls: "拖滑块加大分离量；圆环在方框正中时按住按钮或空格；← → 调滑块",
  seconds: 110,
  difficulty: "beginner",
  side: "mixed",
  weakEye: true,
  hold: true,
  result,
  create: (world) => new AlignGame(world),
  preview(eyes, w, h) {
    eyes.clear();
    const p: Painter = eyes.painter();
    // 卡片会把预览图的上下裁掉一截（最宽的版面上 350 里只露出中间的 187），方框得整个留在中间那一条里
    const side = Math.min(w * 0.6, h * 0.5);
    const { frame, ring } = ringParts(10, "right");
    p.add(frame.eye, frame.dx, frameAt(w / 2, h / 2, side));
    p.add(ring.eye, ring.dx, ringAt(w / 2, h / 2, side));
    p.flush();
  },
};

import { BOTH_COLOR, type Anaglyph, type Painter } from "../core/anaglyph";
import { fmtAmount, fmtClock, fmtDelta } from "../core/format";
import { demandToPx, eyeOffsets } from "../core/optics";
import { h, inputRange } from "./dom";
import { cage, text, tiger, type Ctx } from "./draw";
import { keyEye } from "./eyes";
import type { Game, GameDef, GameWorld, ResultRow } from "./types";

const SLIDER_MIN = -20;
const SLIDER_MAX = 20;
const HOLD_NEEDED = 5;
/** 从舒适位置出发，最多再往外推多少 */
const REACH = 16;

type Stage = "measure" | "train";

function comfortNote(v: number): string {
  if (v < -1) {
    return "放松时画面要往散开方向错开才能居中，说明双眼放松时偏向散开（外隐斜方向）。这是估计值，受距离感影响通常偏小，只用来和自己比较。";
  }
  if (v > 1) return "放松时画面要往集合方向错开才能居中，说明双眼放松时偏向集合方向（内隐斜方向）。估计值，只用来和自己比较。";
  return "放松时双眼基本正位。";
}

class TigerGame implements Game {
  private stage: Stage = "measure";
  /** 画面上老虎和笼子的错位，Δ */
  private demand = 0;
  /** 放松时能让老虎居中的错位，Δ */
  private comfort = 0;
  private holdTime = 0;
  private totalHold = 0;
  private peak = 0;
  private scale = 1;
  private readonly slider: HTMLInputElement;

  constructor(private readonly world: GameWorld) {
    this.onResize(world.w, world.h);
    this.slider = inputRange("range wide", { min: SLIDER_MIN, max: SLIDER_MAX, step: 0.5, value: 0 });
    this.slider.addEventListener("input", () => {
      this.demand = Number(this.slider.value);
    });
    const confirm = h(
      "button",
      { class: "btn small", type: "button", onclick: () => this.confirm() },
      "老虎在正中间了",
    );
    world.shell.controls.append(h("span", { class: "ctl-label" }, "调整错位"), this.slider, confirm);
  }

  onResize(w: number, h: number): void {
    this.scale = Math.max(0.5, Math.min(1.1, Math.min(w / 640, h / 420)));
  }

  /** 老虎交给非主视眼看（让它多参与），笼子给另一只。资料里没选非主视眼时，两步各换一只眼 */
  private get tigerEye(): "left" | "right" {
    return keyEye(this.world.weakEye, this.stage === "measure" ? 0 : 1);
  }

  private confirm(): void {
    if (this.stage !== "measure") return;
    this.comfort = this.demand;
    this.stage = "train";
    this.world.shell.controls.replaceChildren();
    this.world.shell.setHint("按住 = 老虎关在笼子正中且清晰");
    this.world.shell.toast("从放松的位置出发，按住并让老虎一直待在笼子正中", "info");
  }

  onHold(held: boolean): void {
    if (!held) this.holdTime = 0;
  }

  onKey(key: string): void {
    if (this.stage !== "measure" || (key !== "ArrowLeft" && key !== "ArrowRight")) return;
    const next = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, this.demand + (key === "ArrowRight" ? 0.5 : -0.5)));
    this.slider.value = String(next);
    this.demand = next;
  }

  update(dt: number): void {
    if (this.stage === "train") {
      const cap = Math.min(SLIDER_MAX, this.comfort + REACH);
      if (this.world.shell.isHeld) {
        this.demand = Math.min(cap, this.demand + dt);
        this.holdTime += dt;
        this.totalHold += dt;
        if (this.holdTime >= HOLD_NEEDED) this.peak = Math.max(this.peak, this.demand - this.comfort);
      } else {
        this.demand = Math.max(this.comfort, this.demand - 2.5 * dt);
        this.holdTime = 0;
      }
    }
    this.world.shell.setHud({ info: fmtDelta(this.demand), score: Math.round(this.peak * 10) });
  }

  render(): void {
    const { eyes, w, h, geometry } = this.world;
    const o = eyeOffsets(demandToPx(this.demand, geometry));
    const k = this.scale;
    const cx = w / 2;
    const cy = h / 2 + 10;
    const p = eyes.painter();
    eyes.clear();
    const other = this.tigerEye === "left" ? "right" : "left";
    p.add(
      this.tigerEye,
      o[this.tigerEye],      (ctx) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(k * 0.66, k * 0.66);
        tiger(ctx);
        ctx.restore();
      },
    );
    p.add(
      other,
      o[other],
      (ctx) => {
        ctx.save();
        ctx.translate(cx, cy);
        // 笼子正中的刻度线：老虎的身体中心对准它
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -138 * k);
        ctx.lineTo(0, -100 * k);
        ctx.moveTo(0, 100 * k);
        ctx.lineTo(0, 138 * k);
        ctx.stroke();
        cage(ctx, 380 * k, 236 * k, 9);
        ctx.restore();
      },
    );
    const measuring = this.stage === "measure";
    const reach = Math.min(REACH, SLIDER_MAX - this.comfort);
    p.add("both", 0, (ctx) => {
      text(
        ctx,
        measuring ? "放松地看屏幕，把老虎移到笼子正中间" : "按住，让老虎一直待在笼子正中",
        w / 2,
        48,
        22,
      );
      if (!measuring) {
        // 训练阶段：显示从舒适位置往外推出了多少
        const barW = Math.min(360, w * 0.5);
        const x = cx - barW / 2;
        const y = h - 46;
        const frac = Math.max(0, Math.min(1, (this.demand - this.comfort) / Math.max(1, reach)));
        ctx.fillStyle = BOTH_COLOR;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(x, y, barW, 6);
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x, y, barW * frac, 6);
        ctx.globalAlpha = 1;
        text(ctx, fmtAmount(this.demand - this.comfort, 0), cx, y - 16, 15, "center", 400);
      }
    });
    p.flush();
  }

  metrics(): Record<string, number> {
    return {
      comfort: this.stage === "measure" ? this.demand : this.comfort,
      peak: this.peak,
      holdSeconds: this.totalHold,
    };
  }
}

const result = (m: Record<string, number>): ResultRow[] => [
  { label: "舒适位置", value: fmtDelta(m.comfort ?? 0), note: comfortNote(m.comfort ?? 0) },
  {
    label: "额外集合保持",
    value: fmtAmount(m.peak ?? 0),
    note: "从舒适位置出发，还能多向内集合并保持 5 秒的量。这个数在变大，就是集合能力在进步。",
  },
  { label: "累计保持时间", value: fmtClock(m.holdSeconds ?? 0) },
];

function preview(eyes: Anaglyph, w: number, h: number): void {
  eyes.clear();
  const p: Painter = eyes.painter();
  const o = eyeOffsets(9);
  const k = Math.min(w / 440, h / 270);
  p.add("left", o.left, (ctx: Ctx) => {
    ctx.translate(w / 2, h / 2);
    ctx.scale(k, k);
    tiger(ctx);
  });
  p.add("right", o.right, (ctx: Ctx) => {
    ctx.translate(w / 2, h / 2);
    cage(ctx, 400, 250, 8);
  });
  p.flush();
}

export const tigerCage: GameDef = {
  id: "tiger-cage",
  category: "simultaneous",
  name: "老虎进笼",
  en: "Tiger In Cage",
  blurb: "经典的同时视训练图：一只眼看老虎，另一只眼看笼子。把老虎关进笼子，并保持住。",
  how: [
    "戴上眼镜：一只眼看到老虎，另一只眼看到笼子，两只眼各看各的。",
    "老虎交给你的非主视眼看，让它多参与；还没选非主视眼时，两步各换一只眼。",
    "第一步：放松地看屏幕，拖动滑块或按 ← →，把老虎的身体对准笼子正中的刻度线，然后点确认。",
    "第二步：从放松的位置出发，按住「按住」或空格，画面会慢慢错开，你要让老虎一直待在笼子正中。",
    "重影或看不清就松开，会自动退回去。",
  ],
    tip: {
      exo: "放松时的位置能大致反映眼位偏向。训练量从那里起步，是最接近同视机做法的家庭版。",
      eso: "第二步练的是向内集合。内隐斜以「维持」为目标，练到不舒服就停，不追求更大的量。",
      unset: "放松时的位置能大致反映眼位偏向。训练量从那里起步，是最接近同视机做法的家庭版。",
    },
  controls: "← → 或滑块调整错位；确认后按住 = 老虎在笼子正中",
  seconds: 200,
  difficulty: "intermediate",
  weakEye: true,
  hold: true,
  classic: true,
  result,
  create: (world) => new TigerGame(world),
  preview,
};

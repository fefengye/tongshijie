import { type Anaglyph, type DrawFn, type Painter } from "../core/anaglyph";
import type { Eye } from "../core/settings";
import { circle, ellipse, polygon, roundRect, text, type Ctx } from "./draw";
import { h } from "./dom";
import { eyeName, keyEye, otherEye } from "./eyes";
import { binocular, offsetsFor } from "./shared";
import { loadTip } from "./tips";
import { LOAD_OPTION, type Game, type GameDef, type GameWorld, type PointerKind, type ResultRow } from "./types";

/** 画面上下留给标题和地面的高度 */
const TOP = 70;
const GROUND = 30;

/** 空隙占画面高度的比例：这一趟穿过的柱子越多越窄，收到不到两成为止 */
export const gapFor = (passed: number): number => Math.max(0.17, 0.3 - passed * 0.008);
/** 石柱移动的速度（按 600 高的画面算，像素 / 秒）：穿过的越多越快，封顶 */
export const speedFor = (passed: number): number => Math.min(330, 190 + passed * 6);

interface Pillar {
  x: number;
  w: number;
  /** 空隙正中的高度 */
  gapY: number;
  gap: number;
  counted: boolean;
}

type Stage = "ready" | "fly" | "dead";

/** 一段石柱：圆角的柱身，上面刻几道石缝 */
function stone(x: number, y: number, w: number, height: number): DrawFn {
  return (ctx) => {
    if (height <= 0) return;
    roundRect(ctx, x, y, w, height, Math.min(10, w * 0.15));
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let sy = y + 46; sy < y + height - 12; sy += 46) {
      ctx.moveTo(x + 3, sy);
      ctx.lineTo(x + w - 3, sy);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
  };
}

/** 小鸟（朝右飞）。alive 为 false 时翅膀垂着 */
function bird(ctx: Ctx, alive: boolean): void {
  ellipse(ctx, 0, 0, 22, 15);
  ctx.fill();
  circle(ctx, 13, -10, 11);
  ctx.fill();
  // 喙
  polygon(ctx, [
    [21, -15],
    [37, -9],
    [21, -3],
  ]);
  ctx.fill();
  // 尾巴
  polygon(ctx, [
    [-18, -5],
    [-34, -14],
    [-29, 0],
    [-34, 10],
    [-18, 5],
  ]);
  ctx.fill();
  // 眼睛挖空
  ctx.globalCompositeOperation = "destination-out";
  circle(ctx, 16, -12, 3.4);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  // 翅膀：从身上斜着伸出去的一片
  ctx.save();
  ctx.translate(-3, -1);
  ctx.rotate(alive ? -0.55 : 0.95);
  ellipse(ctx, -2, 11, 9, 17);
  ctx.fill();
  ctx.restore();
}

export class FlightGame implements Game {
  private stage: Stage = "ready";
  private y = 0;
  private vy = 0;
  private pillars: Pillar[] = [];
  /** 这一趟穿过的柱子数，和一局里最多的那一趟 */
  private passed = 0;
  private best = 0;
  private total = 0;
  private crashes = 0;
  /** 第几趟：没选非主视眼时一趟换一只眼看小鸟 */
  private run = 0;
  /** 撞到以后到重新出发还剩多久 */
  private dead = 0;
  private time = 0;
  private birdEye: Eye;

  constructor(private readonly world: GameWorld) {
    this.birdEye = keyEye(world.weakEye, 0);
    this.reset();
    world.shell.controls.append(h("button", { class: "key-btn", type: "button", onclick: () => this.flap() }, h("kbd", null, "空格"), "飞一下"));
  }

  /** 画面大小和 600 高相比的倍率：小鸟、速度都按它缩放 */
  private scale(): number {
    return Math.max(0.6, Math.min(1.25, this.world.h / 600));
  }

  private birdX(): number {
    return Math.max(70, this.world.w * 0.28);
  }

  private mid(): number {
    return (TOP + this.world.h - GROUND) / 2;
  }

  private reset(): void {
    this.y = this.mid();
    this.vy = 0;
    this.pillars = [];
    this.passed = 0;
    this.stage = "ready";
  }

  private spawn(): Pillar {
    const { rng, w, h } = this.world;
    const gap = gapFor(this.passed) * h;
    const half = gap / 2;
    return { x: w + 10, w: h * 0.105, gapY: rng.range(TOP + half + 24, h - GROUND - half - 24), gap, counted: false };
  }

  private flap(): void {
    if (this.stage === "dead") {
      // 撞到以后稍等一下就能再来，不用干等
      if (this.dead <= 0.7) this.nextRun();
      return;
    }
    this.stage = "fly";
    this.vy = -this.world.h * 0.6;
  }

  private crash(): void {
    this.stage = "dead";
    this.dead = 1.3;
    this.crashes++;
    this.world.shell.note(false);
    this.world.shell.toast(`撞到了，这一趟穿过 ${this.passed} 根`, "bad");
  }

  private nextRun(): void {
    this.run++;
    this.birdEye = keyEye(this.world.weakEye, this.run);
    this.reset();
    const { shell, weakEye } = this.world;
    if (!weakEye) shell.toast(`小鸟换给${eyeName(this.birdEye)}看`, "info");
    shell.setHint(weakEye ? `小鸟交给${eyeName(this.birdEye)}看` : `小鸟交给${eyeName(this.birdEye)}看（两只眼轮着来）`);
  }

  update(dt: number): void {
    const { w, h, shell } = this.world;
    const k = this.scale();
    const r = 16 * k;
    this.time += dt;
    if (this.stage === "ready") {
      // 等着出发：轻轻上下浮
      this.y = this.mid() + Math.sin(this.time * 3) * 10;
    } else {
      this.vy = Math.min(h * 1.1, this.vy + h * 2.4 * dt);
      this.y += this.vy * dt;
    }
    if (this.stage === "fly") {
      const speed = speedFor(this.passed) * k;
      const spacing = Math.max(250, w * 0.42);
      const last = this.pillars[this.pillars.length - 1];
      if (!last || last.x < w - spacing) this.pillars.push(this.spawn());
      for (const p of this.pillars) p.x -= speed * dt;
      this.pillars = this.pillars.filter((p) => p.x + p.w > 0);
      const bx = this.birdX();
      for (const p of this.pillars) {
        if (p.counted) continue;
        // 整根柱子落到了小鸟后面：穿过了
        if (p.x + p.w < bx - r) {
          p.counted = true;
          this.passed++;
          this.total++;
          if (this.passed > this.best) this.best = this.passed;
          shell.score += 10;
          shell.note(true);
          // 每穿 5 根升一档：更快、更窄
          if (this.passed % 5 === 0) {
            shell.levelUp();
            shell.toast(`这一趟已经穿过 ${this.passed} 根`, "ok");
          }
        } else if (bx + r * 0.8 > p.x && bx - r * 0.8 < p.x + p.w && Math.abs(this.y - p.gapY) + r * 0.85 > p.gap / 2) {
          this.crash();
          break;
        }
      }
      if (this.stage === "fly" && (this.y < TOP + r || this.y > h - GROUND - r)) this.crash();
    } else if (this.stage === "dead") {
      this.dead -= dt;
      // 掉到地上就躺着
      if (this.y > h - GROUND - r) {
        this.y = h - GROUND - r;
        this.vy = 0;
      }
      if (this.dead <= 0) this.nextRun();
    }
    shell.setHud({ info: `这一趟 ${this.passed} 根 · 最多 ${this.best} 根` });
  }

  onPointer(_x: number, _y: number, kind: PointerKind): void {
    if (kind === "down") this.flap();
  }

  onKey(key: string): void {
    if (key === " " || key === "ArrowUp") this.flap();
  }

  render(): void {
    const { eyes, w, h } = this.world;
    const o = offsetsFor(this.world);
    const k = this.scale();
    const birdEye = this.birdEye;
    const rockEye = otherEye(birdEye);
    const bx = this.birdX();
    const p = eyes.painter();
    eyes.clear();
    for (const pillar of this.pillars) {
      const top = pillar.gapY - pillar.gap / 2;
      const bottom = pillar.gapY + pillar.gap / 2;
      p.add(rockEye, o[rockEye], stone(pillar.x, TOP - 12, pillar.w, top - TOP + 12));
      p.add(rockEye, o[rockEye], stone(pillar.x, bottom, pillar.w, h - GROUND - bottom));
    }
    const y = this.y;
    const tilt = this.stage === "dead" ? Math.min(1.5, (1.3 - this.dead) * 2.5) : Math.max(-0.45, Math.min(0.8, this.vy / (h * 1.2)));
    p.add(birdEye, o[birdEye], (ctx) => {
      ctx.save();
      ctx.translate(bx, y);
      ctx.rotate(tilt);
      ctx.scale(k, k);
      bird(ctx, this.stage !== "dead");
      ctx.restore();
    });
    const ready = this.stage === "ready";
    const fy = y;
    binocular(p, o, (ctx) => {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h - GROUND);
      ctx.lineTo(w, h - GROUND);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(0, TOP);
      ctx.lineTo(w, TOP);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      text(ctx, "点一下飞一下，从石柱的空隙里穿过去", w / 2, 48, 22);
      if (ready) text(ctx, "点一下出发", bx, fy - 44 * k, 17, "center", 400);
    });
    p.flush();
  }

  metrics(): Record<string, number> {
    return { passed: this.best, total: this.total, crashes: this.crashes };
  }
}

const result = (m: Record<string, number>): ResultRow[] => [
  {
    label: "一趟最多穿过",
    value: `${m.passed ?? 0} 根`,
    note: "小鸟和石柱分别给两只眼看：少了哪一只眼，都穿不过去。这个数在变大，就是两只眼配合得更好。",
  },
  { label: "一共穿过", value: `${m.total ?? 0} 根` },
  { label: "撞到的次数", value: `${m.crashes ?? 0} 次` },
];

/** 预览图：小鸟在两组石柱之间，下面是地面 */
function preview(eyes: Anaglyph, w: number, h: number): void {
  const k = Math.min(w / 300, h / 290);
  const pw = 48 * k;
  const ground = h - 12;
  const rockEye: Eye = "right";
  eyes.clear();
  const p: Painter = eyes.painter();
  p.add(rockEye, 0, stone(w * 0.6, 0, pw, h * 0.3));
  p.add(rockEye, 0, stone(w * 0.6, h * 0.64, pw, ground - h * 0.64));
  p.add(rockEye, 0, stone(w * 0.9, 0, pw, h * 0.2));
  p.add(rockEye, 0, stone(w * 0.9, h * 0.74, pw, ground - h * 0.74));
  p.add(otherEye(rockEye), 0, (ctx) => {
    ctx.translate(w * 0.36, h * 0.48);
    ctx.scale(k, k);
    bird(ctx, true);
  });
  p.add("both", 0, (ctx) => {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(w, ground);
    ctx.stroke();
  });
  p.flush();
}

export const forestFlight: GameDef = {
  id: "forest-flight",
  category: "simultaneous",
  name: "林间飞行",
  en: "Forest Flight",
  blurb: "小鸟给一只眼看，石柱给另一只眼看。点一下飞一下，从石柱的空隙里穿过去。",
  how: [
    "戴上眼镜。小鸟只有一只眼看得到，石柱只有另一只眼看得到，要两只眼一起才找得到空隙。",
    "点一下画面（或按空格、↑），小鸟就往上飞一下；不点就往下掉。",
    "穿过一根石柱得 10 分。穿过的越多，石柱越窄、来得越快；撞到就重新出发一趟。",
  ],
  tip: loadTip("穿空隙"),
  controls: "点一下画面或按空格，小鸟就往上飞一下",
  seconds: 100,
  difficulty: "intermediate",
  weakEye: true,
  options: [LOAD_OPTION],
  result,
  create: (world) => new FlightGame(world),
  preview,
};

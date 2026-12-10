import { type Anaglyph, type Painter } from "../core/anaglyph";
import { Rng } from "../core/rng";
import { curvePath, smoothCurves, text, type Curve, type Pt } from "./draw";
import { binocular, offsetsFor } from "./shared";
import { LOAD_OPTION, type Game, type GameDef, type GameWorld, type ResultRow } from "./types";

interface Puzzle {
  tracks: Curve[][];
  target: number;
  /** 每条线终点的高度，标签框画在这里 */
  ends: number[];
}

const EYES = ["left", "right"] as const;
const BOX = { w: 62, h: 48, x: 150 };
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const letter = (i: number) => String.fromCharCode(65 + i);

/** 生成 n 条从左到右互相穿插的线。每一列都重新打乱高度，线与线才会交叉 */
function buildPuzzle(rng: Rng, w: number, h: number, n: number): Puzzle {
  const left = 84;
  const right = w - BOX.x;
  const top = h * 0.2;
  const bottom = h * 0.82;
  const slotY = (i: number) => top + ((bottom - top) * (i + 0.5)) / n;
  const cols = 6 + n;
  const columns: number[][] = [rng.shuffle(range(n))];
  for (let c = 1; c < cols; c++) {
    const prev = columns[c - 1];
    let next = prev;
    for (let tries = 0; tries < 20 && next === prev; tries++) {
      const cand = rng.shuffle(range(n));
      if (cand.some((slot, i) => slot !== prev[i])) next = cand;
    }
    columns.push(next);
  }
  const tracks = columns[0].map((_, i) => {
    const edge = (c: number) => c === 0 || c === cols - 1;
    const pts: Pt[] = columns.map((col, c) => ({
      x: left + ((right - left) * c) / (cols - 1) + (edge(c) ? 0 : rng.range(-16, 16)),
      y: slotY(col[i]) + (edge(c) ? 0 : rng.range(-14, 14)),
    }));
    return smoothCurves(pts);
  });
  return { tracks, target: rng.int(0, n - 1), ends: tracks.map((t) => t[t.length - 1].p1.y) };
}

export class TraceGame implements Game {
  private puzzle: Puzzle = { tracks: [], target: 0, ends: [] };
  private correct = 0;
  private wrong = 0;
  private maxLines = 3;
  private flash = 0;
  private time = 0;

  constructor(private readonly world: GameWorld) {}

  onResize(w: number, h: number): void {
    this.deal(w, h);
  }

  /** 答对越多，同时要追踪的线越多 */
  private deal(w: number, h: number): void {
    const n = Math.min(6, 3 + Math.floor(this.correct / 4));
    // 线变多了就是升了一档
    if (n > this.maxLines) this.world.shell.levelUp();
    this.maxLines = Math.max(this.maxLines, n);
    this.puzzle = buildPuzzle(this.world.rng, w, h, n);
    this.flash = 0;
    this.world.shell.setHud({ level: `${n} 条线` });
  }

  update(dt: number): void {
    this.time += dt;
    if (this.flash > 0) {
      this.flash -= dt;
      if (this.flash <= 0) this.deal(this.world.w, this.world.h);
    }
  }

  private answer(pick: number): void {
    if (this.flash > 0 || !this.puzzle.tracks.length) return;
    const ok = pick === this.puzzle.target;
    this.flash = ok ? 0.6 : 1.5;
    const shell = this.world.shell;
    shell.note(ok);
    if (ok) {
      this.correct++;
      // 先按这一题的用时算加分，再把计时清零；反过来写加分就永远是满分
      shell.score += 10 + Math.max(0, Math.round(10 - this.time / 2));
      this.time = 0;
      shell.toast("对了", "ok");
    } else {
      this.wrong++;
      shell.score = Math.max(0, shell.score - 5);
      shell.toast(`正确答案是 ${letter(this.puzzle.target)}`, "bad");
    }
  }

  onPointer(x: number, y: number, kind: string): void {
    if (kind !== "down") return;
    const cx = this.world.w - BOX.x + 58;
    this.puzzle.ends.forEach((ey, i) => {
      if (Math.abs(x - cx) < BOX.w / 2 + 8 && Math.abs(y - ey) < BOX.h / 2 + 8) this.answer(i);
    });
  }

  onKey(key: string): void {
    const i = key.toUpperCase().charCodeAt(0) - 65;
    if (i >= 0 && i < this.puzzle.ends.length) this.answer(i);
  }

  render(): void {
    const { eyes, w } = this.world;
    const o = offsetsFor(this.world);
    const p = eyes.painter();
    const line = (c: Curve, width: number) => (ctx: CanvasRenderingContext2D) => {
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      curvePath(ctx, c);
      ctx.stroke();
    };
    eyes.clear();
    // 每条线都按段在两只眼之间交替：任何一只眼单独看，线都是断的
    this.puzzle.tracks.forEach((track, i) => {
      track.forEach((c, j) => {
        const eye = EYES[(i + j) % 2];
        p.add(eye, o[eye], line(c, 4.5));
      });
    });
    const target = this.puzzle.tracks[this.puzzle.target];
    binocular(p, o, (ctx) => {
      // 起点
      this.puzzle.tracks.forEach((track, i) => {
        const s = track[0].p0;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
        if (i === this.puzzle.target) ctx.fill();
        else ctx.stroke();
      });
      const start = target[0].p0;
      text(ctx, "起点", start.x, start.y - 28, 16, "center", 400);
      // 终点标签
      this.puzzle.ends.forEach((ey, i) => {
        const x = w - BOX.x + 58 - BOX.w / 2;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, ey - BOX.h / 2, BOX.w, BOX.h);
        text(ctx, letter(i), x + BOX.w / 2, ey, 24);
      });
      text(ctx, "沿线追到右边，点出它通向哪个字母", w / 2, 48, 22);
      // 展示答案：整条线盖一层白
      if (this.flash > 0) {
        ctx.globalAlpha = Math.min(1, this.flash * 2);
        for (const c of target) {
          ctx.lineWidth = 7;
          curvePath(ctx, c);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    });
    p.flush();
  }

  metrics(): Record<string, number> {
    return { correct: this.correct, wrong: this.wrong, lines: this.maxLines };
  }
}

const result = (m: Record<string, number>): ResultRow[] => {
  const rows: ResultRow[] = [{ label: "答对 / 答错", value: `${m.correct ?? 0} / ${m.wrong ?? 0}` }];
  if ((m.wrong ?? 0) > (m.correct ?? 0)) {
    rows[0].note = "线总是断掉、追不下去，多半是有一只眼的画面被盖住了。亮度可以在设置里单独调，或先把游戏时长缩短一点。";
  }
  return rows;
};

function preview(eyes: Anaglyph, w: number, h: number, rng: Rng): void {
  const PW = 1100;
  const PH = 620;
  const puzzle = buildPuzzle(rng, PW, PH, 3);
  const k = Math.min((w * 0.94) / PW, (h * 0.82) / PH);
  eyes.clear();
  const p: Painter = eyes.painter();
  for (const [i, track] of puzzle.tracks.entries()) {
    track.forEach((c, j) => {
      const eye = EYES[(i + j) % 2];
      p.add(eye, 0, (ctx) => {
        ctx.translate((w - PW * k) / 2, (h - PH * k) / 2);
        ctx.scale(k, k);
        ctx.lineWidth = 4.5 / k;
        ctx.lineCap = "round";
        curvePath(ctx, c);
        ctx.stroke();
      });
    });
  }
  p.flush();
}

export const traceLines: GameDef = {
  id: "trace-lines",
  category: "simultaneous",
  name: "轨迹追踪",
  en: "Line Tracing",
  blurb: "几条线在两只眼之间交替出现。任何一只眼单独看都是断的，必须两只眼接力才能追到终点。",
  how: [
    "戴上眼镜。从左边实心的「起点」出发，沿着线往右追，点出它通向哪个字母（或按字母键）。",
    "每条线都按段分别给两只眼看：追的时候目光要在两眼之间来回切换，有一只眼被盖住，线就断了。",
    "答对越多，同时交叉的线越多。",
  ],
  tip: {
    exo: "加一点集合负荷（开始前可调），在向内集合的状态下做追踪，比单纯追线更贴近日常用眼。",
    eso: "不加集合负荷，照常追踪就好。",
    unset: "可以加一点集合负荷（开始前可调），在向内集合的状态下做追踪。还不确定自己是哪一种隐斜时，先保持不加。",
  },
  controls: "点击终点字母，或直接按 A–F",
  seconds: 90,
  difficulty: "beginner",
  classic: true,
  options: [LOAD_OPTION],
  result,
  create: (world) => new TraceGame(world),
  preview,
};

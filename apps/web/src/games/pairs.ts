import { type Anaglyph, type Painter } from "../core/anaglyph";
import type { Eye } from "../core/settings";
import { circle, polygon, roundRect, star, text, type Ctx } from "./draw";
import { otherEye } from "./eyes";
import { binocular, offsetsFor } from "./shared";
import type { Game, GameDef, GameWorld, PointerKind, ResultRow } from "./types";

const COLS = 4;
const ROWS = 4;
/** 每副牌有几对（也是图案的种数） */
const PAIRS = 8;
/** 翻错以后给多久记住位置 */
const MISS_PAUSE = 1.1;
/** 配完一副以后停一下再发下一副 */
const DEAL_PAUSE = 0.9;

type Mark = "down" | "up" | "done";

interface Card {
  symbol: number;
  /** 这张牌的牌面只有这只眼看得到 */
  eye: Eye;
  mark: Mark;
}

/** 八种图案：圆、三角、方块、星、心、菱形、十字、环 */
function symbol(ctx: Ctx, kind: number, cx: number, cy: number, r: number): void {
  switch (kind) {
    case 0:
      circle(ctx, cx, cy, r);
      ctx.fill();
      break;
    case 1:
      polygon(ctx, [
        [cx, cy - r],
        [cx + r * 0.95, cy + r * 0.75],
        [cx - r * 0.95, cy + r * 0.75],
      ]);
      ctx.fill();
      break;
    case 2:
      roundRect(ctx, cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7, r * 0.2);
      ctx.fill();
      break;
    case 3:
      star(ctx, cx, cy + r * 0.1, r * 1.05, r * 0.48);
      ctx.fill();
      break;
    case 4:
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.8);
      ctx.bezierCurveTo(cx - r * 1.35, cy - r * 0.1, cx - r * 0.65, cy - r * 1.05, cx, cy - r * 0.35);
      ctx.bezierCurveTo(cx + r * 0.65, cy - r * 1.05, cx + r * 1.35, cy - r * 0.1, cx, cy + r * 0.8);
      ctx.fill();
      break;
    case 5:
      polygon(ctx, [
        [cx, cy - r],
        [cx + r * 0.75, cy],
        [cx, cy + r],
        [cx - r * 0.75, cy],
      ]);
      ctx.fill();
      break;
    case 6: {
      const a = r * 0.34;
      const b = r * 0.95;
      polygon(ctx, [
        [cx - a, cy - b],
        [cx + a, cy - b],
        [cx + a, cy - a],
        [cx + b, cy - a],
        [cx + b, cy + a],
        [cx + a, cy + a],
        [cx + a, cy + b],
        [cx - a, cy + b],
        [cx - a, cy + a],
        [cx - b, cy + a],
        [cx - b, cy - a],
        [cx - a, cy - a],
      ]);
      ctx.fill();
      break;
    }
    default:
      circle(ctx, cx, cy, r * 0.8);
      ctx.lineWidth = r * 0.45;
      ctx.stroke();
  }
}

/** 一张牌：s 是边长。牌面朝上时画图案（只给 card.eye 看），朝下时画牌背（两只眼都看得到） */
function paintCard(card: Card, x: number, y: number, s: number): { eye: Eye | "both"; draw: (ctx: Ctx) => void } {
  const inset = s * 0.05;
  const radius = s * 0.14;
  if (card.mark === "down") {
    return {
      eye: "both",
      draw: (ctx) => {
        ctx.lineWidth = 2;
        roundRect(ctx, x + inset, y + inset, s - inset * 2, s - inset * 2, radius);
        ctx.stroke();
        // 牌背中间一个小菱形
        const c = s / 2;
        polygon(ctx, [
          [x + c, y + s * 0.34],
          [x + s * 0.66, y + c],
          [x + c, y + s * 0.66],
          [x + s * 0.34, y + c],
        ]);
        ctx.lineWidth = 2;
        ctx.stroke();
      },
    };
  }
  const faded = card.mark === "done";
  return {
    eye: card.eye,
    draw: (ctx) => {
      ctx.globalAlpha = faded ? 0.45 : 1;
      ctx.lineWidth = 3;
      roundRect(ctx, x + inset, y + inset, s - inset * 2, s - inset * 2, radius);
      ctx.stroke();
      symbol(ctx, card.symbol, x + s / 2, y + s / 2, s * 0.26);
      ctx.globalAlpha = 1;
    },
  };
}

export class PairGame implements Game {
  private cards: Card[] = [];
  /** 已经翻开、等着配对的那一张 */
  private open: Card | null = null;
  /** 翻错以后到翻回去还剩多久 */
  private pause = 0;
  /** 用过键盘以后才画出光标 */
  private cursor = -1;
  private pairs = 0;
  private rounds = 0;
  private misses = 0;

  constructor(private readonly world: GameWorld) {
    this.deal();
  }

  /** 发一副：8 个图案各两张，一张给左眼看、一张给右眼看，打乱位置 */
  private deal(): void {
    const deck: Card[] = [];
    for (let symbol = 0; symbol < PAIRS; symbol++) {
      const first: Eye = this.world.rng.int(0, 1) === 0 ? "left" : "right";
      deck.push({ symbol, eye: first, mark: "down" }, { symbol, eye: otherEye(first), mark: "down" });
    }
    this.cards = this.world.rng.shuffle(deck);
    this.open = null;
    this.pause = 0;
  }

  private pick(card: Card): void {
    if (this.pause > 0 || card.mark !== "down") return;
    const shell = this.world.shell;
    card.mark = "up";
    const open = this.open;
    if (!open) {
      this.open = card;
      return;
    }
    this.open = null;
    if (open.symbol === card.symbol) {
      open.mark = "done";
      card.mark = "done";
      this.pairs++;
      shell.note(true);
      shell.score += 20;
      if (this.cards.every((c) => c.mark === "done")) {
        this.rounds++;
        this.pause = DEAL_PAUSE;
        shell.toast("配完一副，再来一副", "ok");
      } else shell.toast("配上了", "ok");
      return;
    }
    this.misses++;
    this.pause = MISS_PAUSE;
    shell.note(false);
  }

  update(dt: number): void {
    this.world.shell.setHud({ level: `第 ${this.rounds + 1} 副`, info: `已配上 ${this.pairs} 对` });
    if (this.pause <= 0) return;
    this.pause -= dt;
    if (this.pause > 0) return;
    if (this.cards.every((c) => c.mark === "done")) this.deal();
    else for (const c of this.cards) if (c.mark === "up") c.mark = "down";
  }

  /** 每张牌多大、从哪里开始摆 */
  private layout(): { size: number; gap: number; x0: number; y0: number } {
    const { w, h } = this.world;
    const size = Math.max(36, Math.min(150, Math.floor(Math.min((w - 48) / 4.5, (h - 136) / 4.5))));
    const gap = Math.round(size * 0.13);
    return { size, gap, x0: Math.round((w - (size * COLS + gap * (COLS - 1))) / 2), y0: Math.max(86, Math.round((h - (size * ROWS + gap * (ROWS - 1))) / 2 + 10)) };
  }

  private at(x: number, y: number): Card | null {
    const { size, gap, x0, y0 } = this.layout();
    const col = Math.floor((x - x0 + gap / 2) / (size + gap));
    const row = Math.floor((y - y0 + gap / 2) / (size + gap));
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    const card = this.cards[row * COLS + col];
    const inside = (v: number, from: number) => v >= from - gap / 2 && v <= from + size + gap / 2;
    return card && inside(x, x0 + col * (size + gap)) && inside(y, y0 + row * (size + gap)) ? card : null;
  }

  onPointer(x: number, y: number, kind: PointerKind): void {
    if (kind !== "down") return;
    const card = this.at(x, y);
    if (card) {
      this.cursor = this.cards.indexOf(card);
      this.pick(card);
    }
  }

  onKey(key: string): void {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (key in step) {
      const [dx, dy] = step[key];
      const col = Math.max(0, Math.min(COLS - 1, (this.cursor < 0 ? COLS * ROWS / 2 : this.cursor) % COLS + dx));
      const row = Math.max(0, Math.min(ROWS - 1, Math.floor(this.cursor < 0 ? COLS * ROWS / 2 : this.cursor / COLS) + dy));
      this.cursor = row * COLS + col;
      return;
    }
    if (key === "Enter" || key === " ") {
      const card = this.cards[this.cursor < 0 ? Math.floor(COLS * ROWS / 2) : this.cursor];
      if (card) this.pick(card);
    }
  }

  render(): void {
    const { eyes, w } = this.world;
    const o = offsetsFor(this.world);
    const { size, gap, x0, y0 } = this.layout();
    const p = eyes.painter();
    eyes.clear();
    this.cards.forEach((card, i) => {
      const x = x0 + (i % COLS) * (size + gap);
      const y = y0 + Math.floor(i / COLS) * (size + gap);
      const part = paintCard(card, x, y, size);
      if (part.eye === "both") binocular(p, o, part.draw);
      else p.add(part.eye, o[part.eye], part.draw);
    });
    binocular(p, o, (ctx) => {
      text(ctx, "翻开两张，找出图案相同的一对", w / 2, 48, 22);
      // 配上的那几张打勾
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      this.cards.forEach((card, i) => {
        if (card.mark !== "done") return;
        const cx = x0 + (i % COLS) * (size + gap) + size * 0.74;
        const cy = y0 + Math.floor(i / COLS) * (size + gap) + size * 0.26;
        ctx.beginPath();
        ctx.moveTo(cx - size * 0.1, cy);
        ctx.lineTo(cx - size * 0.02, cy + size * 0.08);
        ctx.lineTo(cx + size * 0.14, cy - size * 0.1);
        ctx.stroke();
      });
      // 键盘的光标
      if (this.cursor >= 0) {
        const cx = x0 + (this.cursor % COLS) * (size + gap) - 5;
        const cy = y0 + Math.floor(this.cursor / COLS) * (size + gap) - 5;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        roundRect(ctx, cx, cy, size + 10, size + 10, size * 0.18);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
    p.flush();
  }

  metrics(): Record<string, number> {
    return { rounds: this.rounds, pairs: this.pairs, misses: this.misses };
  }
}

const result = (m: Record<string, number>): ResultRow[] => [
  {
    label: "配完的副数",
    value: `${m.rounds ?? 0} 副`,
    note: "每张牌面只有一只眼看得到。翻开的牌是空白的，说明那只眼的画面被盖住了：放松一点，让两种颜色都保持可见。",
  },
  { label: "配上的对数", value: `${m.pairs ?? 0} 对` },
  { label: "翻错的次数", value: `${m.misses ?? 0} 次` },
];

/** 预览图：三行牌，有的还扣着，有一对已经配上 */
function preview(eyes: Anaglyph, w: number, h: number): void {
  const size = Math.min(w * 0.26, h * 0.27);
  const gap = size * 0.13;
  const x0 = (w - (size * 3 + gap * 2)) / 2;
  const y0 = (h - (size * 3 + gap * 2)) / 2;
  const faces: Array<[number, Eye, Mark]> = [
    [3, "left", "done"],
    [3, "right", "done"],
    [5, "right", "up"],
    [0, "left", "down"],
    [4, "left", "down"],
    [6, "right", "down"],
    [1, "right", "down"],
    [2, "left", "down"],
    [7, "left", "down"],
  ];
  eyes.clear();
  const p: Painter = eyes.painter();
  faces.forEach(([symbol, eye, mark], i) => {
    const x = x0 + (i % 3) * (size + gap);
    const y = y0 + Math.floor(i / 3) * (size + gap);
    const part = paintCard({ symbol, eye, mark }, x, y, size);
    p.add(part.eye, 0, part.draw);
  });
  p.flush();
}

export const matchPairs: GameDef = {
  id: "match-pairs",
  category: "simultaneous",
  name: "配对翻牌",
  en: "Match Pairs",
  blurb: "16 张牌里藏着 8 对相同的图案，一张给左眼看、一张给右眼看。翻开两张，找出同一对。",
  how: [
    "戴上眼镜。牌背两只眼都看得到；翻开的牌面只有一只眼看得到：每一对里，一张给左眼看，另一张给右眼看。",
    "点两张牌。图案相同就配上了，会一直翻开着；不同就翻回去，记住它们的位置。",
    "8 对全部配上就是一副，接着配下一副。翻开的牌看着是空白的，说明那只眼的画面被盖住了。",
  ],
  controls: "点击牌翻开；方向键移动，回车或空格翻开",
  seconds: 110,
  difficulty: "beginner",
  result,
  create: (world) => new PairGame(world),
  preview,
};

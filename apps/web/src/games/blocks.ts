import { type Anaglyph, type DrawFn, type Painter } from "../core/anaglyph";
import type { Eye } from "../core/settings";
import { roundRect, text, type Ctx } from "./draw";
import { h } from "./dom";
import { eyeName, keyEye, otherEye } from "./eyes";
import { binocular, offsetsFor } from "./shared";
import { loadTip } from "./tips";
import { LOAD_OPTION, type Game, type GameDef, type GameWorld, type ResultRow } from "./types";

const COLS = 8;
const ROWS = 13;
/** 棋盘有几列几行（测试用） */
export const BOARD = { cols: COLS, rows: ROWS };
/** 没选非主视眼时，每下完这么多个方块，换一只眼看下落的方块 */
const TURN = 5;
/** 消掉 1–4 行各加多少分 */
const LINE_SCORE = [0, 100, 300, 500, 800];

type Cell = readonly [number, number];

interface Shape {
  /** 方块写在多大的方阵里，旋转就按这个方阵转 */
  size: number;
  cells: readonly Cell[];
}

/** 七种方块：I、O、T、S、Z、J、L */
const SHAPES: readonly Shape[] = [
  { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { size: 3, cells: [[0, 1], [1, 1], [2, 1], [1, 0]] },
  { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];

/** 顺时针转 90 度：(x, y) → (边长 − 1 − y, x) */
const turned = (shape: Shape): Shape => ({ size: shape.size, cells: shape.cells.map(([x, y]) => [shape.size - 1 - y, x]) });
const emptyGrid = (): number[][] => Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));

interface Piece extends Shape {
  /** 方阵左上角在棋盘上的列、行 */
  x: number;
  y: number;
}

/** 一格方块：四周留一点缝，挨着的方块才分得开 */
function block(x: number, y: number, size: number): DrawFn {
  return (ctx) => {
    roundRect(ctx, x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84, size * 0.2);
    ctx.fill();
  };
}

export class BlocksGame implements Game {
  private grid = emptyGrid();
  private piece: Piece | null = null;
  private next: Shape = SHAPES[0];
  private nextEye: Eye;
  /** 下落的方块给哪只眼看（非主视眼）；落好的一摞给另一只 */
  private pieceEye: Eye;
  /** 离上一次下落过了多久 */
  private fall = 0;
  /** 手指按着「加速」 */
  private soft = false;
  /** 消行时闪一下的剩余时间；这期间没有下落的方块 */
  private flash = 0;
  private clearing: number[] = [];
  private lines = 0;
  private placed = 0;
  private level = 0;

  constructor(private readonly world: GameWorld) {
    this.nextEye = keyEye(world.weakEye, 0);
    this.pieceEye = this.nextEye;
    this.spawn();
    const button = (key: string, label: string, press: () => void, release?: () => void) => {
      const b = h("button", { class: "key-btn", type: "button" }, h("kbd", null, key), label);
      if (release) {
        // 加速：按住期间一直快，松手恢复。用指针事件而不是 click，才知道什么时候松手
        b.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          press();
        });
        for (const type of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(type, release);
      } else b.addEventListener("click", press);
      world.shell.controls.append(b);
    };
    button("←", "左移", () => this.move(-1, 0));
    button("→", "右移", () => this.move(1, 0));
    button("↑", "旋转", () => this.rotate());
    button(
      "↓",
      "加速",
      () => {
        this.soft = true;
        this.drop();
      },
      () => {
        this.soft = false;
      },
    );
  }

  private fits(piece: Piece, x: number, y: number): boolean {
    return piece.cells.every(([cx, cy]) => {
      const col = x + cx;
      const row = y + cy;
      return col >= 0 && col < COLS && row < ROWS && (row < 0 || !this.grid[row][col]);
    });
  }

  private move(dx: number, dy: number): boolean {
    const p = this.piece;
    if (!p || !this.fits(p, p.x + dx, p.y + dy)) return false;
    p.x += dx;
    p.y += dy;
    return true;
  }

  private rotate(): void {
    const p = this.piece;
    if (!p) return;
    const next = turned(p);
    // 贴着墙转不过来时，先往里挪一两格再试
    for (const kick of [0, -1, 1, -2, 2]) {
      if (this.fits({ ...next, x: p.x, y: p.y }, p.x + kick, p.y)) {
        p.cells = next.cells;
        p.x += kick;
        return;
      }
    }
  }

  /** 往下走一步，走不动就落定。键盘的 ↓ 每按一次走一步，按住不放系统会连着发键 */
  private drop(): void {
    if (this.flash > 0) return;
    if (this.move(0, 1)) this.fall = 0;
    else this.lock();
  }

  /** 多少秒下一格：消掉的行越多越快，按着加速时再快一截 */
  private interval(): number {
    return Math.max(0.14, 0.85 * 0.9 ** this.lines) / (this.soft ? 12 : 1);
  }

  private spawn(): void {
    this.piece = { ...this.next, x: Math.floor((COLS - this.next.size) / 2), y: -1 };
    this.next = this.world.rng.pick(SHAPES);
    this.fall = 0;
    this.pieceEye = this.nextEye;
    this.nextEye = keyEye(this.world.weakEye, Math.floor((this.placed + 1) / TURN));
    const { shell, weakEye } = this.world;
    if (!weakEye && this.placed > 0 && this.placed % TURN === 0) shell.toast(`下落的方块换给${eyeName(this.pieceEye)}看`, "info");
    shell.setHint(weakEye ? `下落的方块交给${eyeName(this.pieceEye)}看` : `下落的方块交给${eyeName(this.pieceEye)}看（两只眼轮着来）`);
    shell.setHud({ level: this.level ? `第 ${this.level + 1} 档` : "", info: `已消 ${this.lines} 行` });
  }

  private lock(): void {
    const p = this.piece;
    if (!p) return;
    let over = false;
    for (const [cx, cy] of p.cells) {
      const row = p.y + cy;
      if (row < 0) over = true;
      else this.grid[row][p.x + cx] = 1;
    }
    this.placed++;
    this.piece = null;
    const shell = this.world.shell;
    shell.score += 5;
    if (over) {
      this.grid = emptyGrid();
      shell.toast("堆到顶了，清空重来", "info");
      this.spawn();
      return;
    }
    this.clearing = this.grid.flatMap((row, y) => (row.every(Boolean) ? [y] : []));
    if (!this.clearing.length) {
      this.spawn();
      return;
    }
    const n = this.clearing.length;
    this.lines += n;
    this.flash = 0.32;
    shell.note(true);
    shell.score += LINE_SCORE[n];
    shell.toast(`消掉 ${n} 行`, "ok");
    // 每消两行升一档：落得更快
    const level = Math.floor(this.lines / 2);
    if (level > this.level) {
      this.level = level;
      shell.levelUp();
    }
  }

  /** 消掉的行拿走，上面的落下来 */
  private collapse(): void {
    this.grid = this.grid.filter((_, y) => !this.clearing.includes(y));
    while (this.grid.length < ROWS) this.grid.unshift(Array<number>(COLS).fill(0));
    this.clearing = [];
  }

  onKey(key: string): void {
    if (key === "ArrowLeft") this.move(-1, 0);
    else if (key === "ArrowRight") this.move(1, 0);
    else if (key === "ArrowUp" || key === "x" || key === "X") this.rotate();
    else if (key === "ArrowDown") this.drop();
  }

  update(dt: number): void {
    if (this.flash > 0) {
      this.flash -= dt;
      if (this.flash <= 0) {
        this.collapse();
        this.spawn();
      }
      return;
    }
    this.fall += dt;
    const step = this.interval();
    while (this.piece && this.fall >= step) {
      this.fall -= step;
      if (!this.move(0, 1)) this.lock();
    }
  }

  render(): void {
    const { eyes, w, h } = this.world;
    const o = offsetsFor(this.world);
    const cell = Math.max(10, Math.min(Math.floor((h - 104) / ROWS), Math.floor((w * 0.5) / COLS)));
    const bw = COLS * cell;
    const x0 = Math.round((w - bw) / 2);
    const y0 = Math.max(76, Math.round((h - ROWS * cell) / 2));
    const pieceEye = this.pieceEye;
    const stackEye = otherEye(pieceEye);
    const p = eyes.painter();
    eyes.clear();

    // 落好的一摞
    this.grid.forEach((row, y) =>
      row.forEach((filled, x) => {
        if (filled) p.add(stackEye, o[stackEye], block(x0 + x * cell, y0 + y * cell, cell));
      }),
    );

    // 正在消的行闪白
    if (this.flash > 0) {
      const blink = 0.25 + 0.75 * Math.abs(Math.sin(this.flash * 40));
      for (const y of this.clearing) {
        for (let x = 0; x < COLS; x++) {
          const draw = block(x0 + x * cell, y0 + y * cell, cell);
          p.add("both", 0, (ctx: Ctx) => {
            ctx.globalAlpha = blink;
            draw(ctx);
            ctx.globalAlpha = 1;
          });
        }
      }
    }

    // 下落的方块：刚出现时最上面那一行还在棋盘外面，不画
    const piece = this.piece;
    if (piece) {
      for (const [cx, cy] of piece.cells) {
        if (piece.y + cy >= 0) p.add(pieceEye, o[pieceEye], block(x0 + (piece.x + cx) * cell, y0 + (piece.y + cy) * cell, cell));
      }
    }

    // 棋盘的边框和淡淡的格子；放得下时左边写消了几行，右边是下一块
    const side = Math.max(72, Math.round(cell * 3.4));
    const room = w - bw;
    const panels = room >= side * 2 + 64 ? 2 : room >= side + 48 ? 1 : 0;
    const top = y0 - 6;
    const bottom = y0 + ROWS * cell + 6;
    binocular(p, o, (ctx) => {
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 - 6, top, bw + 12, bottom - top);      ctx.globalAlpha = 0.1;
      ctx.beginPath();
      for (let x = 1; x < COLS; x++) {
        ctx.moveTo(x0 + x * cell, y0);
        ctx.lineTo(x0 + x * cell, y0 + ROWS * cell);
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.moveTo(x0, y0 + y * cell);
        ctx.lineTo(x0 + bw, y0 + y * cell);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      text(ctx, "接住下落的方块，填满一行就消掉", w / 2, 48, 22);
    });
    if (panels === 2) {
      const x = x0 - 16 - side;
      binocular(p, o, (ctx) => {
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y0, side, side);
        text(ctx, "已消行", x + side / 2, y0 + 20, 15, "center", 400);
        text(ctx, String(this.lines), x + side / 2, y0 + side / 2 + 14, 40);
      });
    }
    if (panels >= 1) {
      const x = x0 + bw + 16;
      const mini = cell * 0.6;
      const span = this.next.size * mini;
      const nextEye = this.nextEye;
      binocular(p, o, (ctx) => {
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y0, side, side);
        text(ctx, "下一块", x + side / 2, y0 + 20, 15, "center", 400);
      });
      for (const [cx, cy] of this.next.cells) {
        p.add(nextEye, o[nextEye], block(x + (side - span) / 2 + cx * mini, y0 + (side - span) / 2 + cy * mini, mini));
      }
    }
    p.flush();
  }

  metrics(): Record<string, number> {
    return { lines: this.lines, pieces: this.placed };
  }
}

const result = (m: Record<string, number>): ResultRow[] => [
  {
    label: "消掉的行数",
    value: `${m.lines ?? 0} 行`,
    note: "下落的方块和落好的那一摞分别给两只眼看：少了哪一只眼，都接不准。行数在变多，说明两只眼配合得更好。",
  },
  { label: "放好的方块", value: `${m.pieces ?? 0} 块` },
];

/** 预览图：底下几行是落好的一摞，上面一个方块正在落，右边是「下一块」 */
function preview(eyes: Anaglyph, w: number, h: number): void {
  const rows = ["..X...X.", "..X.XXX.", ".XXXXXX.", "XXXXXXXX"];
  const cell = Math.min((w * 0.94) / (COLS + 3.6), (h * 0.84) / 7.4);
  const bw = COLS * cell;
  const x0 = w / 2 - bw / 2 - cell * 0.8;
  const y0 = h / 2 - 3.7 * cell;
  const stackEye: Eye = "right";
  const pieceEye = otherEye(stackEye);
  eyes.clear();
  const p: Painter = eyes.painter();
  rows.forEach((row, r) =>
    [...row].forEach((c, x) => {
      if (c === "X") p.add(stackEye, 0, block(x0 + x * cell, y0 + (3 + r) * cell, cell));
    }),
  );
  for (const [x, y] of [
    [5, 0],
    [5, 1],
    [5, 2],
    [6, 2],
  ]) {
    p.add(pieceEye, 0, block(x0 + x * cell, y0 + y * cell, cell));
  }
  const bx = x0 + bw + cell * 0.6;
  const by = y0 + 2 * cell;
  p.add("both", 0, (ctx: Ctx) => {
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.strokeRect(bx, by, cell * 3, cell * 3);
  });
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ]) {
    p.add(pieceEye, 0, block(bx + x * cell, by + y * cell, cell));
  }
  p.flush();
}

export const fallingBlocks: GameDef = {
  id: "falling-blocks",
  category: "simultaneous",
  name: "方块坠落",
  en: "Falling Blocks",
  blurb: "下落的方块给一只眼看，落好的一摞给另一只眼看。左右移、旋转、加速，接准位置，填满一行就消掉。",
  how: [
    "戴上眼镜。下落的方块只有一只眼看得到，落好的一摞只有另一只眼看得到，要两只眼一起才接得准。",
    "← → 左右移动，↑ 旋转，↓ 加速下落；手机点画面下面的按钮。",
    "一行填满就消掉。消掉的行越多，方块落得越快。",
  ],
  tip: loadTip("接方块"),
  controls: "← → 移动    ↑ 旋转    ↓ 加速",
  seconds: 120,
  difficulty: "intermediate",
  weakEye: true,
  options: [LOAD_OPTION],
  result,
  create: (world) => new BlocksGame(world),
  preview,
};

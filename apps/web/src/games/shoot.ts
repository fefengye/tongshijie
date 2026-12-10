import { type Anaglyph, type Painter } from "../core/anaglyph";
import { circle, text } from "./draw";
import { offsetsFor } from "./shared";
import { LOAD_OPTION, type Game, type GameDef, type GameWorld, type ResultRow, type PointerKind } from "./types";

type Kind = "full" | "ring" | "core";
type RingEye = "left" | "right";

interface Target {
  x: number;
  y: number;
  r: number;
  kind: Kind;
  ringEye: RingEye;
  age: number;
  life: number;
  vx: number;
  vy: number;
  state: "live" | "hit" | "bad";
  anim: number;
}

const FADE = 0.45;

class ShootGame implements Game {
  private targets: Target[] = [];
  private spawnIn = 0.3;
  private combo = 0;
  private bestCombo = 0;
  private hits = 0;
  private decoys = 0;
  private time = 0;

  constructor(private readonly world: GameWorld) {}

  update(dt: number): void {
    this.time += dt;
    for (const t of this.targets) {
      t.age += dt;
      if (t.state === "live") {
        t.x += t.vx * dt;
        t.y += t.vy * dt;
      } else {
        t.anim += dt;
      }
    }
    this.targets = this.targets.filter((t) => (t.state === "live" ? t.age < t.life : t.anim < FADE));
    this.spawnIn -= dt;
    if (this.spawnIn <= 0) {
      this.spawn();
      this.spawnIn = Math.max(0.45, 0.8 - this.time / 160);
    }
    this.world.shell.setHud({ info: this.combo >= 2 ? `连击 ${this.combo}` : "" });
  }

  private spawn(): void {
    const { rng, w, h } = this.world;
    const roll = rng.next();
    const kind: Kind = roll < 0.45 ? "full" : roll < 0.72 ? "ring" : "core";
    let x = w / 2;
    let y = h / 2;
    // 找一个不和现有目标重叠的位置
    for (let tries = 0; tries < 14; tries++) {
      x = rng.range(80, w - 80);
      y = rng.range(110, h - 70);
      if (this.targets.every((t) => Math.hypot(t.x - x, t.y - y) > 120)) break;
    }
    this.targets.push({
      x,
      y,
      r: Math.max(26, Math.min(34, this.world.h * 0.06)),
      kind,
      // 靶环给哪只眼看是随机的，两只眼都会轮到"看环"和"看心"
      ringEye: rng.int(0, 1) === 0 ? "left" : "right",
      age: 0,
      life: Math.max(1.5, 2.5 - this.time / 110),
      vx: rng.range(-26, 26),
      vy: rng.range(-18, 18),
      state: "live",
      anim: 0,
    });
  }

  private hit(t: Target): void {
    const shell = this.world.shell;
    shell.note(t.kind === "full");
    if (t.kind === "full") {
      t.state = "hit";
      this.hits++;
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      shell.score += 10 + Math.min(10, this.combo);
    } else {
      t.state = "bad";
      this.combo = 0;
      this.decoys++;
      shell.score = Math.max(0, shell.score - 10);
      shell.toast(t.kind === "ring" ? "只有靶环，没有靶心：是诱饵" : "只有靶心，没有靶环：是诱饵", "bad");
    }
  }

  onPointer(x: number, y: number, kind: PointerKind): void {
    if (kind !== "down") return;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      if (t.state === "live" && Math.hypot(t.x - x, t.y - y) <= t.r + 10) return this.hit(t);
    }
  }

  render(): void {
    const { eyes, w } = this.world;
    const o = offsetsFor(this.world);
    const p = eyes.painter();
    eyes.clear();
    for (const t of this.targets) {
      let alpha = 1;
      let r = t.r;
      if (t.state === "live") {
        alpha = Math.min(1, t.age / 0.15, (t.life - t.age) / FADE);
      } else {
        const k = t.anim / FADE;
        alpha = 1 - k;
        r = t.state === "hit" ? t.r * (1 + 0.6 * k) : t.r * (1 + 0.12 * Math.sin(k * Math.PI * 8));
      }
      const ringEye = t.ringEye;
      const coreEye = ringEye === "left" ? "right" : "left";
      if (t.kind !== "core") {
        p.add(ringEye, o[ringEye], (ctx) => {
          ctx.globalAlpha = alpha;
          circle(ctx, t.x, t.y, r);
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.globalAlpha = 1;
        });
      }
      if (t.kind !== "ring") {
        p.add(coreEye, o[coreEye], (ctx) => {
          ctx.globalAlpha = alpha;
          circle(ctx, t.x, t.y, r * 0.38);
          ctx.fill();
          ctx.globalAlpha = 1;
        });
      }
    }
    p.add("both", 0, (ctx) => text(ctx, "只打圈和心套在一起的目标", w / 2, 48, 22, "center", 400));
    p.flush();
  }

  metrics(): Record<string, number> {
    return { hits: this.hits, decoys: this.decoys, combo: this.bestCombo };
  }
}

const result = (m: Record<string, number>): ResultRow[] => {
  const rows: ResultRow[] = [
    { label: "命中 / 误击诱饵", value: `${m.hits ?? 0} / ${m.decoys ?? 0}` },
    { label: "最高连击", value: String(m.combo ?? 0) },
  ];
  if ((m.decoys ?? 0) > (m.hits ?? 0) / 2) {
    rows[0].note = "经常点到诱饵，说明有一只眼的画面时有时无。可以先去「轨迹追踪」热身，或在设置里把偏暗的那只眼调亮。";
  }
  return rows;
};

function preview(eyes: Anaglyph, w: number, h: number): void {
  eyes.clear();
  const p: Painter = eyes.painter();
  const r = Math.min(w, h) * 0.2;
  const items: Array<[number, number, Kind, RingEye]> = [
    [w * 0.3, h * 0.36, "full", "left"],
    [w * 0.72, h * 0.3, "ring", "right"],
    [w * 0.5, h * 0.74, "core", "left"],
  ];
  for (const [x, y, kind, ringEye] of items) {
    const coreEye = ringEye === "left" ? "right" : "left";
    if (kind !== "core") p.add(ringEye, 0, (ctx) => { circle(ctx, x, y, r); ctx.lineWidth = 5; ctx.stroke(); });
    if (kind !== "ring") p.add(coreEye, 0, (ctx) => { circle(ctx, x, y, r * 0.38); ctx.fill(); });
  }
  p.flush();
}

export const aimShoot: GameDef = {
  id: "aim-shoot",
  category: "simultaneous",
  name: "瞄准射击",
  en: "Aim And Shoot",
  blurb: "靶环给一只眼看，靶心给另一只看：圈和心套在一起的才是真目标，其余都是诱饵。",
  how: [
    "戴上眼镜。画面里飘着靶环和靶心，各只有一只眼能看到。",
    "靶环和靶心套在一起的才是真目标，点它。只有环或只有心的都是诱饵，点了会扣分。",
    "如果总是分不清，说明有一只眼的画面被盖住了：放松，让两种颜色都保持可见。",
  ],
  tip: {
    exo: "加一点集合负荷（开始前可调），在向内集合的状态下同时用两只眼，是外隐斜很实用的练法。",
    eso: "不加集合负荷，照常瞄准就好。",
    unset: "可以加一点集合负荷（开始前可调），在向内集合的状态下练习。还不确定自己是哪一种隐斜时，先保持不加。",
  },
  controls: "点击圈和心套在一起的目标",
  seconds: 60,
  difficulty: "beginner",
  options: [LOAD_OPTION],
  result,
  create: (world) => new ShootGame(world),
  preview,
};

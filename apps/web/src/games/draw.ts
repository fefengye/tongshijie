export type Ctx = CanvasRenderingContext2D;

export interface Pt {
  x: number;
  y: number;
}

export function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, Math.PI * 2);
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rotation = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rotation, 0, Math.PI * 2);
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function polygon(ctx: Ctx, pts: ReadonlyArray<readonly [number, number]>): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

export function star(ctx: Ctx, x: number, y: number, outer: number, inner: number, points = 5): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function text(ctx: Ctx, str: string, x: number, y: number, size: number, align: CanvasTextAlign = "center", weight = 700): void {
  ctx.font = `${weight} ${size}px "Bahnschrift", "DengXian", "等线", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

/** 一段二次曲线 */
export interface Curve {
  p0: Pt;
  c: Pt;
  p1: Pt;
}

export function curvePath(ctx: Ctx, c: Curve): void {
  ctx.beginPath();
  ctx.moveTo(c.p0.x, c.p0.y);
  ctx.quadraticCurveTo(c.c.x, c.c.y, c.p1.x, c.p1.y);
}

/** 把一串点变成首尾相接的平滑二次曲线 */
export function smoothCurves(points: Pt[]): Curve[] {
  if (points.length < 2) return [];
  const out: Curve[] = [];
  let start = points[0];
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  for (let i = 1; i < points.length - 1; i++) {
    const m = mid(points[i], points[i + 1]);
    out.push({ p0: start, c: points[i], p1: m });
    start = m;
  }
  const last = points[points.length - 1];
  out.push({ p0: start, c: last, p1: last });
  return out;
}

/** E 字的轮廓路径，几何和 core/rds 的 eMask 一致（开口依次朝右 / 下 / 左 / 上） */
export function eOutline(ctx: Ctx, cx: number, cy: number, size: number, bar: number, dir: 0 | 1 | 2 | 3): void {
  const half = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.beginPath();
  ctx.rect(-half, -half, bar, size);
  ctx.rect(-half, -half, size, bar);
  ctx.rect(-half, -bar / 2, size, bar);
  ctx.rect(-half, half - bar, size, bar);
  ctx.restore();
}

// ---------- 小动物：各由两部分组成，分别给两只眼看，融合后才是完整的一只 ----------

/** 猫脸：outline = 脸的轮廓和眼睛，features = 鼻子、嘴、胡须 */
export function catFace(ctx: Ctx, part: "outline" | "features", lineWidth = 8): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = lineWidth;
  if (part === "outline") {
    // 耳朵（每只都要单独填充，后一个路径会覆盖前一个）
    polygon(ctx, [
      [-92, -38],
      [-78, -148],
      [-18, -92],
    ]);
    ctx.fill();
    polygon(ctx, [
      [92, -38],
      [78, -148],
      [18, -92],
    ]);
    ctx.fill();
    circle(ctx, 0, 0, 100);
    ctx.fill();
    // 眼睛挖空：同一个图层里描边和填充同色，画了也看不见
    ctx.globalCompositeOperation = "destination-out";
    for (const x of [-42, 42]) {
      ellipse(ctx, x, -18, 13, 20);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  } else {
    polygon(ctx, [
      [-16, 26],
      [16, 26],
      [0, 46],
    ]);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.quadraticCurveTo(-14, 76, -40, 66);
    ctx.moveTo(0, 46);
    ctx.quadraticCurveTo(14, 76, 40, 66);
    ctx.stroke();
    for (const side of [-1, 1]) {
      for (const [dy, tilt] of [
        [-6, 0.25],
        [14, 0],
        [34, -0.25],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 44, 44 + dy);
        ctx.lineTo(side * 128, 44 + dy + tilt * 84 * side);
        ctx.stroke();
      }
    }
  }
}

/** 小狗脸：outline = 头和耳朵、眼睛，features = 鼻子、嘴、舌头 */
export function puppyFace(ctx: Ctx, part: "outline" | "features", lineWidth = 8): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = lineWidth;
  if (part === "outline") {
    ellipse(ctx, -96, 6, 34, 72, -0.28);
    ctx.fill();
    ellipse(ctx, 96, 6, 34, 72, 0.28);
    ctx.fill();
    ellipse(ctx, 0, 0, 92, 82);
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    for (const x of [-38, 38]) {
      circle(ctx, x, -18, 12);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  } else {
    ellipse(ctx, 0, 12, 18, 13);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 25);
    ctx.quadraticCurveTo(-12, 50, -34, 44);
    ctx.moveTo(0, 25);
    ctx.quadraticCurveTo(12, 50, 34, 44);
    ctx.stroke();
    // 舌头
    ctx.beginPath();
    ctx.moveTo(-10, 48);
    ctx.quadraticCurveTo(-12, 84, 0, 86);
    ctx.quadraticCurveTo(12, 84, 10, 48);
    ctx.fill();
  }
}

/** 老虎（侧面剪影）。条纹用挖空的方式画，另一只眼的笼子能从条纹缝里透出来 */
export function tiger(ctx: Ctx): void {
  ctx.beginPath();
  // 身体
  ctx.ellipse(0, 0, 112, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  // 腿
  for (const x of [-78, -44, 46, 80]) {
    ctx.beginPath();
    ctx.roundRect(x - 12, 30, 24, 70, 10);
    ctx.fill();
  }
  // 头和耳朵
  circle(ctx, 104, -58, 46);
  ctx.fill();
  circle(ctx, 84, -100, 14);
  ctx.fill();
  circle(ctx, 124, -100, 14);
  ctx.fill();
  // 尾巴
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-108, -10);
  ctx.quadraticCurveTo(-170, -30, -150, -92);
  ctx.stroke();
  // 挖空：眼睛和条纹
  ctx.globalCompositeOperation = "destination-out";
  circle(ctx, 116, -66, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(138, -44);
  ctx.quadraticCurveTo(150, -46, 150, -56);
  ctx.stroke();
  for (const [x, w] of [
    [-70, 16],
    [-34, 14],
    [2, 16],
    [36, 13],
    [66, 11],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, -56);
    ctx.quadraticCurveTo(x + w, -6, x + 2, 56);
    ctx.lineWidth = w;
    ctx.stroke();
  }
  for (const x of [-78, -44, 46, 80]) {
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 12, 72);
    ctx.lineTo(x + 12, 72);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}

/** 鸟笼：边框 + 竖条 */
export function cage(ctx: Ctx, w: number, h: number, bars: number): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 26);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 1; i < bars; i++) {
    const x = -w / 2 + (w / bars) * i;
    ctx.moveTo(x, -h / 2 + 4);
    ctx.lineTo(x, h / 2 - 4);
  }
  ctx.stroke();
}

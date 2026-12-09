import type { SeriesPoint } from "@eye/shared";
import { fmtDate } from "@/core/format";

/** 走势图的配色：网格线和坐标文字是灰色，数据线是蓝色和深灰，和样式表里的主色、次要文字一致。
 *  画布读不到样式表里的变量，改配色时要一起改 */
const GRID = "#e3e7ed";
const AXIS = "#4f5b6b";
export const BLUE = "#2563eb";
export const GRAY = "#64748b";
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

/** 图高固定 240；width 是实际的显示宽度：按它来画，图上的字才是原字号，不会被缩小 */
const HEIGHT = 240;
const MIN_WIDTH = 320;

export interface Series {
  label: string;
  color: string;
  points: Array<[at: number, value: number]>;
}

/** 服务器给的点 → 画图用的 [时间, 数值]。positive 时去掉 0 和负数（没测出来） */
export const toPoints = (points: SeriesPoint[], positive = false): Array<[number, number]> =>
  points.filter((p) => !positive || p.value > 0).map((p) => [p.at, p.value]);

/** 纵轴的范围：上下各留 12%，最小是 0。所有点一样高时也给一段有高度的范围 */
export function valueRange(values: readonly number[], lowerIsBetter: boolean): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (hi - lo < 1e-6) {
    hi = lo + (lowerIsBetter ? 0 : 1);
    lo = Math.max(0, lo - (lowerIsBetter ? 1 : 0));
  }
  let span = hi - lo;
  if (span < 1e-6) {
    hi = lo + 1;
    span = 1;
  }
  return [Math.max(0, lo - span * 0.12), hi + span * 0.12];
}

/** 相邻两个刻度差多少：决定刻度上写几位小数 */
const decimalsOf = (step: number): number => Math.max(0, -Math.floor(Math.log10(step)));

/** 纵轴上的刻度：只取好读的数（1、2、5 乘 10 的整数次方），一般三到六条 */
export function ticks(lo: number, hi: number): number[] {
  if (!(hi > lo)) return [lo];
  const unit = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(unit));
  // 1、2、5、10 里挑一个和 unit 最接近的（比的是倍数）
  const norm = [1, 2, 5, 10].reduce((best, n) => (Math.abs(Math.log(n * mag / unit)) < Math.abs(Math.log(best * mag / unit)) ? n : best), 1);
  const step = norm * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(decimalsOf(step)) || 0);
  return out;
}

/**
 * 在画布上画简单趋势折线图：横轴时间，纵轴数值。几条线画在同一张图上，共用纵轴的范围。
 * series 里一个点都没有时什么都不画。
 */
export function drawTrend(canvas: HTMLCanvasElement, width: number, series: readonly Series[], lowerIsBetter = false): void {
  const points = series.flatMap((s) => s.points);
  if (points.length === 0) return;
  const w = Math.max(MIN_WIDTH, Math.round(width));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(HEIGHT * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const pad = { l: 56, r: 136, t: 16, b: 40 };
  const [v0, v1] = valueRange(
    points.map((p) => p[1]),
    lowerIsBetter,
  );
  let t0 = Infinity;
  let t1 = -Infinity;
  for (const [t] of points) {
    if (t < t0) t0 = t;
    if (t > t1) t1 = t;
  }
  // 所有的点都在同一时刻（只练过一次）：点摆在正中，日期只写一个
  const oneMoment = t1 - t0 < 1;
  const plot = w - pad.l - pad.r;
  const X = (t: number): number => pad.l + (oneMoment ? 0.5 : (t - t0) / (t1 - t0)) * plot;
  const Y = (v: number) => pad.t + (1 - (v - v0) / (v1 - v0)) * (HEIGHT - pad.t - pad.b);
  const lastLabel = (v: number) => v.toFixed(v1 < 10 ? 1 : 0);
  const marks = ticks(v0, v1);
  const markDecimals = decimalsOf(marks.length > 1 ? marks[1]! - marks[0]! : 1);

  ctx.strokeStyle = GRID;
  ctx.fillStyle = AXIS;
  ctx.font = `400 16px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1;
  for (const v of marks) {
    const y = Y(v);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillText(v.toFixed(markDecimals), pad.l - 8, y);
  }
  ctx.textBaseline = "top";
  if (oneMoment) {
    ctx.textAlign = "center";
    ctx.fillText(fmtDate(t0).slice(0, 5), X(t0), HEIGHT - 32);
  } else {
    ctx.textAlign = "center";
    ctx.fillText(fmtDate(t0).slice(0, 5), pad.l, HEIGHT - 32);
    ctx.textAlign = "right";
    ctx.fillText(fmtDate(t1).slice(0, 5), w - pad.r, HEIGHT - 32);
  }

  for (const s of series) {
    if (!s.points.length) continue;
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    if (s.points.length > 1) {
      ctx.beginPath();
      s.points.forEach(([t, v], i) => (i === 0 ? ctx.moveTo(X(t), Y(v)) : ctx.lineTo(X(t), Y(v))));
      ctx.stroke();
    }
    for (const [t, v] of s.points) {
      ctx.beginPath();
      ctx.arc(X(t), Y(v), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const [lt, lv] = s.points[s.points.length - 1];
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(`${s.label} ${lastLabel(lv)}`, X(lt) + 8, Y(lv));
  }
}

const MINUS = "\u2212";

/** 棱镜度，带符号：+6.0Δ 表示集合方向，−6.0Δ 表示散开方向 */
export function fmtDelta(v: number, digits = 1): string {
  const sign = v > 0 ? "+" : v < 0 ? MINUS : "";
  return `${sign}${Math.abs(v).toFixed(digits)}Δ`;
}

/** 不带符号的棱镜度 */
export function fmtAmount(v: number, digits = 1): string {
  return `${Math.abs(v).toFixed(digits)}Δ`;
}

export function fmtArcsec(v: number): string {
  return `${Math.round(v)}\u2033`;
}

/** 秒 → m:ss */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 秒 → "3 分钟" / "3.5 分钟" / "90 秒"（一分钟以上按半分钟取整） */
export function fmtMinutes(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const half = Math.round((sec / 30) * 1) / 2;
  return Number.isInteger(half) ? `${half} 分钟` : `${half} 分钟`;
}

/** epoch 毫秒 → "11-29 21:30" */
export function fmtDate(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 立体视锐的粗略分级，仅作参考 */
export function stereoGrade(arcsec: number): string {
  if (arcsec <= 60) return "良好";
  if (arcsec <= 200) return "较粗";
  return "粗";
}

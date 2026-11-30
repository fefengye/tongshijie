/**
 * 视觉几何换算。所有"屏幕像素 ↔ 棱镜度 / 视角"的换算都走这里。
 *
 * 符号约定（全站统一，改之前先读 AGENTS.md）：
 *   demand > 0 = 集合（BO）：双眼比看向屏幕时更向内转，融合像出现在屏幕前方
 *   demand < 0 = 散开（BI）：双眼比看向屏幕时更向外转，融合像出现在屏幕后方
 */

export interface Geometry {
  /** 屏幕上 1 厘米有多少 CSS 像素（尺子校准得到） */
  pxPerCm: number;
  /** 眼睛到屏幕的距离，厘米 */
  distanceCm: number;
}

/** 未校准时的默认值：按 96 CSS 像素 / 英寸估算 */
export const DEFAULT_PX_PER_CM = 96 / 2.54;

export function defaultGeometry(): Geometry {
  return { pxPerCm: DEFAULT_PX_PER_CM, distanceCm: 50 };
}

/** 1 棱镜度 = 100cm 处偏移 1cm，所以 demand Δ 对应的屏幕偏移是 demand × D / 100 厘米 */
export function demandToPx(demand: number, g: Geometry): number {
  return ((demand * g.distanceCm) / 100) * g.pxPerCm;
}

export function pxToDemand(px: number, g: Geometry): number {
  return (px * 100) / (g.distanceCm * g.pxPerCm);
}

const ARCSEC_PER_RAD = (180 / Math.PI) * 3600;

/** 视差（像素）→ 视角秒。用 atan 而不是小角近似，粗视差时也准确 */
export function pxToArcsec(px: number, g: Geometry): number {
  return Math.atan(px / g.pxPerCm / g.distanceCm) * ARCSEC_PER_RAD;
}

export function arcsecToPx(arcsec: number, g: Geometry): number {
  return Math.tan(arcsec / ARCSEC_PER_RAD) * g.distanceCm * g.pxPerCm;
}

export interface EyeOffsets {
  left: number;
  right: number;
}

/**
 * 给定两眼对应点在屏幕上的距离（像素），返回左右眼图层各自的水平位移。
 * 位移对称分配，融合像因此保持在画面中心。
 *
 * 正值 = 交叉视差（近 / 集合）：左眼看到的图形画在右眼图形的右边。
 * 推导：比屏幕更近的物体，左眼看到的投影落在右眼投影的右侧。
 */
export function eyeOffsets(disparityPx: number): EyeOffsets {
  return { left: disparityPx / 2, right: -disparityPx / 2 };
}

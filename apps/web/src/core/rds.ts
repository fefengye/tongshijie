import type { Rng } from "./rng";

export interface Dot {
  x: number;
  y: number;
}

export interface RdsParams {
  width: number;
  height: number;
  /** 视差，像素。正值 = 交叉视差，图形浮在背景前面 */
  disparity: number;
  /** 判断某个"单眼中心"坐标是否落在浮起的图形里 */
  mask: (x: number, y: number) => boolean;
  /** 每平方像素的点数 */
  density: number;
  rng: Rng;
}

/**
 * 生成一对相关随机点图（RDS）。
 *
 * 坐标都定义在"单眼中心"图上：图形区域内的点，左眼画在 x + d/2、右眼画在 x − d/2；
 * 区域外的点两眼画在同一处。背景点如果被某只眼看到的浮起图形挡住，那只眼就不画它，
 * 和真实物体的遮挡关系一致。这样每只眼单独看都只是均匀的噪点，没有任何图形轮廓。
 */
export function generateRds(p: RdsParams): { left: Dot[]; right: Dot[] } {
  const { width, height, disparity: d, mask, density, rng } = p;
  // 采样区左右各扩出半个视差，图形边缘被"借走"的点数才不会让密度出现缺口
  const margin = Math.abs(d) / 2;
  const count = Math.round((width + margin * 2) * height * density);
  const left: Dot[] = [];
  const right: Dot[] = [];
  for (let i = 0; i < count; i++) {
    const x = rng.range(-margin, width + margin);
    const y = rng.range(0, height);
    if (mask(x, y)) {
      left.push({ x: x + d / 2, y });
      right.push({ x: x - d / 2, y });
    } else {
      if (!mask(x - d / 2, y)) left.push({ x, y });
      if (!mask(x + d / 2, y)) right.push({ x, y });
    }
  }
  return { left, right };
}

export interface RdsFieldParams {
  width: number;
  height: number;
  /** 背景的视差，像素。正值 = 交叉视差（要向内集合才合成），负值 = 非交叉视差（要向外散开才合成） */
  base: number;
  /** 这个「单眼中心」坐标上的点比背景再近多少像素；不在任何图形里时返回 null，这里不画点 */
  depth: (x: number, y: number) => number | null;
  /** depth 会给出的最大值 */
  maxDepth: number;
  /** 每平方像素的点数 */
  density: number;
  rng: Rng;
}

/**
 * 背景本身就带视差的随机点图：整个点阵在 base 这个深度上，里面还可以有更近的图形（depth）。
 * 两只眼各看到一幅点阵，要先把两幅叠成一幅（向内集合或向外散开），叠起来以后图形才浮出来。
 * 点如果被更近的面挡住，那只眼就不画它：每只眼单独看都只是均匀的噪点。
 */
export function generateRdsField(p: RdsFieldParams): { left: Dot[]; right: Dot[] } {
  const { width, height, base, depth, maxDepth, density, rng } = p;
  const margin = (Math.abs(base) + Math.max(0, maxDepth)) / 2;
  const count = Math.round((width + margin * 2) * height * density);
  const left: Dot[] = [];
  const right: Dot[] = [];
  for (let i = 0; i < count; i++) {
    const x = rng.range(-margin, width + margin);
    const y = rng.range(0, height);
    const d = depth(x, y);
    if (d === null) continue;
    const half = (base + d) / 2;
    // 沿着这只眼的视线看过去，更近的深度上还有没有别的面挡着这个点。dir：左眼 +1，右眼 −1
    const blocked = (dir: 1 | -1) =>
      [0, maxDepth].some((k) => {
        if (k <= d) return false;
        const nearer = depth(x + dir * (half - (base + k) / 2), y);
        return nearer !== null && Math.abs(nearer - k) < 1e-6;
      });
    if (!blocked(1)) left.push({ x: x + half, y });
    if (!blocked(-1)) right.push({ x: x - half, y });
  }
  return { left, right };
}

export type Direction = 0 | 1 | 2 | 3;

const DIR_NAMES = ["右", "下", "左", "上"] as const;

/** E 字开口的方向名 */
export function directionName(dir: Direction): string {
  return DIR_NAMES[dir];
}

/**
 * "E" 字的区域判断，开口依次朝右 / 下 / 左 / 上。
 * size 是字的整体边长，bar 是笔画粗细。
 */
export function eMask(
  cx: number,
  cy: number,
  size: number,
  bar: number,
  dir: Direction,
): (x: number, y: number) => boolean {
  const half = size / 2;
  return (x, y) => {
    // 把坐标转正，按"开口朝右"的 E 来判断
    let lx = x - cx;
    let ly = y - cy;
    for (let i = 0; i < dir; i++) [lx, ly] = [ly, -lx];
    const inSpine = lx >= -half && lx <= -half + bar && Math.abs(ly) <= half;
    const inBar =
      lx >= -half &&
      lx <= half &&
      [-half, -bar / 2, half - bar].some((top) => ly >= top && ly <= top + bar);
    return inSpine || inBar;
  };
}

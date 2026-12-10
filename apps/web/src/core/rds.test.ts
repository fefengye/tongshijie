import { describe, expect, it } from "vitest";
import { eMask, generateRds, generateRdsField, type RdsParams } from "./rds";
import { Rng } from "./rng";

const W = 400;
const H = 240;
const DENSITY = 0.012;
const rect = (x: number) => x > 150 && x < 250;

function build(disparity: number, mask: RdsParams["mask"]) {
  return generateRds({ width: W, height: H, disparity, density: DENSITY, mask, rng: new Rng(7) });
}

const key = (d: { x: number; y: number }) => `${d.x},${d.y}`;

describe("随机点立体图", () => {
  it("没有图形时两眼画面完全相同（零视差，不会凭空产生深度）", () => {
    const { left, right } = build(0, () => false);
    expect(left.length).toBeGreaterThan(500);
    expect(new Set(left.map(key))).toEqual(new Set(right.map(key)));
  });

  /** 逐点核对左眼图像里每个点在右眼图像里的对应关系 */
  function assertCorrespondence(d: number): void {
    const { left, right } = build(d, rect);
    const rightSet = new Set(right.map(key));
    let paired = 0;
    for (const p of left) {
      if (rect(p.x - d / 2)) {
        // 图形上的点：另一眼在偏移一个视差的位置
        expect(rightSet.has(key({ x: p.x - d, y: p.y }))).toBe(true);
        paired++;
      } else if (!rect(p.x + d / 2)) {
        // 背景点：两眼重合
        expect(rightSet.has(key(p))).toBe(true);
      }
      // 其余是被图形挡住、只有左眼能看到的背景点
    }
    expect(paired).toBeGreaterThan(50);
  }

  it("正视差（交叉）：图形上的点左眼在右、右眼在左，背景点重合", () => {
    assertCorrespondence(3.5);
  });

  it("负视差（非交叉）：图形上的点方向相反", () => {
    assertCorrespondence(-3.5);
  });

  it("落在浮起图形投影内的点全部来自图形本身，两眼数量相等（被挡住的背景点没画）", () => {
    const d = 6;
    const { left, right } = build(d, rect);
    const onLeftShape = left.filter((p) => rect(p.x - d / 2)).length;
    const onRightShape = right.filter((p) => rect(p.x + d / 2)).length;
    expect(onLeftShape).toBeGreaterThan(50);
    expect(onLeftShape).toBe(onRightShape);
  });

  it("两侧的遮挡条期望等宽，所以两眼点数只差抽样噪声", () => {
    const { left, right } = build(5, rect);
    expect(Math.abs(left.length - right.length)).toBeLessThan(20);
  });

  it("同样的种子生成同样的图（预览图可复现）", () => {
    const a = build(4, rect);
    const b = build(4, rect);
    expect(a.left).toEqual(b.left);
    expect(a.right).toEqual(b.right);
  });
});

// 背景带视差的点阵（集合点阵、散开点阵、同层圆点用它）。两眼图像谁在谁的哪一边，决定了要向内还是向外才能合成
describe("背景带视差的随机点图", () => {
  const EXTRA = 8;

  function field(base: number, depth: (x: number, y: number) => number | null) {
    return generateRdsField({ width: W, height: H, base, depth, maxDepth: EXTRA, density: DENSITY, rng: new Rng(7) });
  }

  it("背景是交叉视差（正值，要向内集合）：左眼的点阵整体在右眼点阵的右边", () => {
    const { left, right } = field(30, () => 0);
    expect(left.length).toBeGreaterThan(500);
    expect(left).toHaveLength(right.length);
    for (let i = 0; i < left.length; i++) {
      expect(left[i].x - right[i].x).toBeCloseTo(30);
      expect(left[i].y).toBe(right[i].y);
    }
  });

  it("背景是非交叉视差（负值，要向外散开）：左眼的点阵在左", () => {
    const { left, right } = field(-30, () => 0);
    expect(left).toHaveLength(right.length);
    for (let i = 0; i < left.length; i++) expect(right[i].x - left[i].x).toBeCloseTo(30);
  });

  it("图形比背景更近：它的点两眼隔得比背景更开，不管背景是集合还是散开", () => {
    for (const base of [40, -40]) {
      const { left, right } = field(base, (x) => (rect(x) ? EXTRA : 0));
      const rightXs = new Set(right.map((d) => d.x));
      let shape = 0;
      let background = 0;
      for (const l of left) {
        // 背景点在另一眼里同一个深度上；图形上的点在更近的深度上
        if (rightXs.has(l.x - base - EXTRA)) shape++;
        else if (rightXs.has(l.x - base)) background++;
      }
      expect(shape).toBeGreaterThan(40);
      expect(background).toBeGreaterThan(300);
    }
  });

  it("没有任何图形时和 generateRds 一模一样（被挡住的背景点只有一只眼看得到）", () => {
    for (const d of [3.5, 6, 12]) {
      const plain = generateRds({ width: W, height: H, disparity: d, density: DENSITY, mask: rect, rng: new Rng(7) });
      const layered = generateRdsField({ width: W, height: H, base: 0, depth: (x) => (rect(x) ? d : 0), maxDepth: d, density: DENSITY, rng: new Rng(7) });
      expect(layered).toEqual(plain);
    }
  });

  it("depth 返回 null 的地方不画点", () => {
    expect(field(20, () => null)).toEqual({ left: [], right: [] });
    // 只有左半边有点（背景 20 像素，左眼往右挪 10、右眼往左挪 10）
    const { left, right } = field(20, (x) => (x < W / 2 ? 0 : null));
    expect(left.length).toBeGreaterThan(200);
    expect(Math.max(...left.map((d) => d.x))).toBeLessThan(W / 2 + 10);
    expect(Math.max(...right.map((d) => d.x))).toBeLessThan(W / 2 - 10);
  });

  it("同样的种子生成同样的图", () => {
    const depth = (x: number) => (rect(x) ? EXTRA : 0);
    expect(field(-24, depth)).toEqual(field(-24, depth));
  });
});

describe("E 字区域", () => {
  const size = 60;
  const bar = 12;

  it("开口朝右：左侧竖笔和三道横笔在字内，缺口不在字内", () => {
    const m = eMask(0, 0, size, bar, 0);
    expect(m(-20, 0)).toBe(true); // 竖笔
    expect(m(0, 0)).toBe(true); // 中间横笔
    expect(m(20, -14)).toBe(false); // 上方缺口
    expect(m(20, 14)).toBe(false); // 下方缺口
    expect(m(5, -9)).toBe(false); // 上横笔与中横笔之间
  });

  it("四个方向：竖笔的位置跟着开口方向转，缺口仍在缺口处", () => {
    const m = (dir: 0 | 1 | 2 | 3) => eMask(0, 0, size, bar, dir);
    // 开口朝右：竖笔在左
    expect(m(0)(-24, 0)).toBe(true);
    expect(m(0)(20, -14)).toBe(false);
    // 开口朝下：竖笔在上
    expect(m(1)(0, -24)).toBe(true);
    expect(m(1)(12, 10)).toBe(false);
    // 开口朝左：竖笔在右
    expect(m(2)(24, 0)).toBe(true);
    expect(m(2)(-20, 14)).toBe(false);
    // 开口朝上：竖笔在下
    expect(m(3)(0, 24)).toBe(true);
    expect(m(3)(12, -10)).toBe(false);
  });

  it("所有方向都落在同样的外接正方形里", () => {
    for (const dir of [0, 1, 2, 3] as const) {
      const m = eMask(100, 50, size, bar, dir);
      expect(m(100, 50)).toBe(true);
      expect(m(100 - size / 2 + 1, 50 - size / 2 + 1)).toBe(true);
      expect(m(100 + size / 2 - 1, 50 + size / 2 - 1)).toBe(true);
      expect(m(100 + size / 2 + 3, 50 + size / 2 + 3)).toBe(false);
      expect(m(100 - size / 2 - 3, 50)).toBe(false);
    }
  });
});

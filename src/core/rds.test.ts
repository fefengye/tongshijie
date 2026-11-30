import { describe, expect, it } from "vitest";
import { eMask, generateRds, type RdsParams } from "./rds";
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

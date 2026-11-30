import { describe, expect, it } from "vitest";
import { eyeColor } from "./anaglyph";
import { arcsecToPx, demandToPx, eyeOffsets, pxToArcsec, pxToDemand, type Geometry } from "./optics";
import { DEFAULT_SETTINGS } from "./settings";

// 50cm 观看距离，96 像素/英寸
const g: Geometry = { pxPerCm: 96 / 2.54, distanceCm: 50 };

describe("棱镜度换算", () => {
  it("1Δ 在 50cm 处对应 0.5cm 的屏幕偏移", () => {
    expect(demandToPx(1, g) / g.pxPerCm).toBeCloseTo(0.5, 10);
  });

  it("来回换算不丢精度", () => {
    for (const d of [-18, -3.5, 0, 2, 12.25, 30]) {
      expect(pxToDemand(demandToPx(d, g), g)).toBeCloseTo(d, 10);
    }
  });

  it("观看距离越近，同样的棱镜度需要的偏移越小", () => {
    expect(demandToPx(10, { ...g, distanceCm: 40 })).toBeLessThan(demandToPx(10, g));
  });
});

describe("视角换算", () => {
  it("50cm 处一个像素约 109 角秒", () => {
    expect(pxToArcsec(1, g)).toBeCloseTo(109, 0);
  });

  it("来回换算不丢精度", () => {
    for (const a of [15, 40, 100, 800, 2400]) {
      expect(pxToArcsec(arcsecToPx(a, g), g)).toBeCloseTo(a, 6);
    }
  });
});

describe("视差方向（安全关键：写反会朝相反方向训练）", () => {
  const PD = 6.2; // 瞳距，厘米

  /** 双眼各自注视自己图层上的同一点后，两条视轴在哪里相交 */
  function intersectionDepth(disparityPx: number): number {
    const x = disparityPx / g.pxPerCm; // 屏幕上的偏移，厘米
    // 左眼在 (-PD/2, 0) 看向 (+x/2, D)，右眼在 (+PD/2, 0) 看向 (-x/2, D)，由对称性交点在中线上
    return (g.distanceCm * PD) / (x + PD);
  }

  it("位移对称分配，两眼图层间距正好等于视差", () => {
    const o = eyeOffsets(48);
    expect(o.left).toBe(24);
    expect(o.right).toBe(-24);
  });

  it("正值 = 交叉视差：左眼图形在右眼图形右边，视轴相交在屏幕之前（集合）", () => {
    const o = eyeOffsets(demandToPx(20, g));
    expect(o.left).toBeGreaterThan(0);
    expect(o.right).toBeLessThan(0);
    expect(intersectionDepth(demandToPx(20, g))).toBeLessThan(g.distanceCm);
  });

  it("负值 = 非交叉视差：左眼图形在左，视轴相交在屏幕之后（散开）", () => {
    const o = eyeOffsets(demandToPx(-10, g));
    expect(o.left).toBeLessThan(0);
    expect(o.right).toBeGreaterThan(0);
    expect(intersectionDepth(demandToPx(-10, g))).toBeGreaterThan(g.distanceCm);
  });

  it("多出来的集合量正好等于设定的棱镜度", () => {
    const px = demandToPx(20, g);
    const d = intersectionDepth(px);
    const extra = 100 * PD * (1 / d - 1 / g.distanceCm);
    expect(extra).toBeCloseTo(20, 10);
  });
});

describe("分眼颜色", () => {
  const s = DEFAULT_SETTINGS;

  it("默认左眼看红、右眼看青", () => {
    expect(eyeColor("left", s)).toBe("rgb(255 0 0)");
    expect(eyeColor("right", s)).toBe("rgb(0 255 255)");
  });

  it("红镜片换到右眼时颜色对调", () => {
    const swapped = { ...s, redEye: "right" as const };
    expect(eyeColor("right", swapped)).toBe("rgb(255 0 0)");
    expect(eyeColor("left", swapped)).toBe("rgb(0 255 255)");
  });

  it("亮度按比例压暗", () => {
    expect(eyeColor("left", { ...s, level: { left: 0.5, right: 1 } })).toBe("rgb(128 0 0)");
  });
});

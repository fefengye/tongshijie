import type { PhoriaChoice } from "../core/phoria";

/** 融合训练的两个方向：集合是向内对眼，散开是向外放松 */
export type Side = "converge" | "diverge";

export const sideName = (side: Side): string => (side === "converge" ? "集合" : "散开");

/** 两个方向用哪种视差，全站只有这一处约定：集合是交叉视差（左眼的画面在右眼画面的右边），散开是非交叉视差 */
export const SIGN: Record<Side, 1 | -1> = { converge: 1, diverge: -1 };

/** 这一类人的重点在不在这一侧：外隐斜多练集合，内隐斜多练散开。还没确定隐斜类型时两边都算 */
export function isFocusSide(side: Side, phoria: PhoriaChoice): boolean {
  if (phoria === "unset") return true;
  return (phoria === "exo") === (side === "converge");
}

/**
 * 带「集合负荷」的游戏在开始前的训练提示。doing 是「在做什么」，写成「接方块」这样的短语。
 * 内隐斜看不到负荷滑块，所以那一句只说照常玩；还没确定的人先保持不加
 */
export function loadTip(doing: string): Partial<Record<PhoriaChoice, string>> {
  return {
    exo: `加一点集合负荷（开始前可调），在向内集合的状态下${doing}，一边玩一边练集合，正是外隐斜需要的组合。`,
    eso: "不加集合负荷，照常玩就好。",
    unset: `可以加一点集合负荷（开始前可调），在向内集合的状态下${doing}。还不确定自己是哪一种隐斜时，先保持不加。`,
  };
}

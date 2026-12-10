import type { PhoriaChoice } from "../core/phoria";

/** 融合训练的两个方向：集合是向内对眼，散开是向外放松 */
export type Side = "converge" | "diverge";

export const sideName = (side: Side): string => (side === "converge" ? "集合" : "散开");

/** 这一类人的重点在不在这一侧：外隐斜多练集合，内隐斜多练散开。还没确定隐斜类型时两边都算 */
export function isFocusSide(side: Side, phoria: PhoriaChoice): boolean {
  if (phoria === "unset") return true;
  return (phoria === "exo") === (side === "converge");
}

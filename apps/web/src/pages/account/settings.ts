import { computed } from "vue";
import type { AccountTab } from "@/core/router";
import { demandToPx, pxToArcsec, type Geometry } from "@/core/optics";
import { FILTER_LABELS, type FilterKind } from "@/core/settings";

/** 「我的」里的五节，顺序就是左边菜单的顺序。key 是地址 #/account/<key> 里的那一段 */
export const TABS: ReadonlyArray<{ key: AccountTab; label: string; description: string }> = [
  { key: "security", label: "账号与安全", description: "登录方式、密码和登录设备" },
  { key: "profile", label: "基本资料", description: "昵称、隐斜类型和非主视眼" },
  { key: "glasses", label: "眼镜校准", description: "红色镜片的位置、镜片类型和两眼画面的亮度" },
  { key: "device", label: "本机设置", description: "观看距离、屏幕尺寸，以及训练时的声音和加油形象" },
  { key: "data", label: "数据", description: "导出自己的训练记录" },
];

export const FILTERS = (Object.keys(FILTER_LABELS) as FilterKind[]).map((value) => ({ value, label: FILTER_LABELS[value] }));

/** 棱镜度和视角的换算结果，跟着距离和屏幕尺寸变 */
export function derivedText(geometry: Geometry, distanceCm: number): string {
  return `换算结果：1Δ = ${demandToPx(1, geometry).toFixed(1)} 像素，1 像素 ≈ ${Math.round(pxToArcsec(1, geometry))}″（按 ${Math.round(distanceCm)} cm 算）。`;
}

/** 滑块用的值：组件收发的都是数组，设置里存的是单个数字 */
export function useNumber(current: () => number, set: (v: number) => void) {
  return computed<number[]>({
    get: () => [current()],
    set: (v) => set(v[0] ?? current()),
  });
}

export const percent = (v: number): string => `${Math.round(v * 100)}%`;

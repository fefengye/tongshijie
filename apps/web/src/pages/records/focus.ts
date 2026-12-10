import type { PhoriaChoice } from "@/core/phoria";

export interface FocusSeries {
  label: string;
  gameId: string;
}

/** 训练记录的第一张图：这一类人最该关注的那条「保持」线 */
export function focusChartOf(phoria: PhoriaChoice): { title: string; note: string; empty: string; series: ReadonlyArray<FocusSeries> } {
  if (phoria === "eso") {
    return {
      title: "散开保持",
      note: "内隐斜最该关注的一条线：能保持 5 秒以上的散开量。",
      empty: "还没练过散开保持。",
      series: [
        { label: "散开保持", gameId: "hold-diverge" },
        { label: "手动散开", gameId: "manual-diverge" },
      ],
    };
  }
  if (phoria === "exo") {
    return {
      title: "集合保持",
      note: "外隐斜最该关注的一条线：能保持 5 秒以上的集合量。",
      empty: "还没练过集合保持。",
      series: [
        { label: "集合保持", gameId: "hold-converge" },
        { label: "手动集合", gameId: "manual-converge" },
      ],
    };
  }
  return {
    title: "融像保持",
    note: "集合、散开两个方向各一条线：能保持 5 秒以上的量。确定隐斜类型以后，这里只留你该关注的那一个方向。",
    empty: "还没练过集合保持或散开保持。",
    series: [
      { label: "集合保持", gameId: "hold-converge" },
      { label: "散开保持", gameId: "hold-diverge" },
    ],
  };
}

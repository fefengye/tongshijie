/** 一组按顺序做完的游戏，结算后可以直接进入下一项 */
export interface Plan {
  id: string;
  name: string;
  blurb: string;
  steps: string[];
}

export const PLANS: Plan[] = [
  {
    id: "exo",
    name: "外隐斜日常流程",
    blurb: "先用同时视热身，再重点练集合，最后用立体视收尾。",
    steps: ["trace-lines", "hold-converge", "vergence-range", "near-balls"],
  },
];

export function findPlan(id: string | null): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

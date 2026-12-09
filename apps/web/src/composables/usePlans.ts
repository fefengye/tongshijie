import type { CurrentPlan } from "@eye/shared";
import { onScopeDispose, shallowRef, type ShallowRef } from "vue";
import { currentPlan, onPlans } from "@/core/plans";

/** 进行中的计划和今天在它上面的进度，响应式的。没有进行中的计划（或者还没取过）是 null */
export function usePlans(): ShallowRef<CurrentPlan | null> {
  const cur = shallowRef<CurrentPlan | null>(currentPlan());
  const off = onPlans(() => {
    cur.value = currentPlan();
  });
  onScopeDispose(off);
  return cur;
}

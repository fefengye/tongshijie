import type { Stats } from "@eye/shared";
import { onScopeDispose, shallowRef, type ShallowRef } from "vue";
import { onStats, stats } from "@/core/stats";

/** 当前账号的汇总（次数、时长、每天练了几场），响应式的。还没取到或没登录时是 null */
export function useStats(): ShallowRef<Stats | null> {
  const all = shallowRef<Stats | null>(stats());
  const off = onStats(() => {
    all.value = stats();
  });
  onScopeDispose(off);
  return all;
}

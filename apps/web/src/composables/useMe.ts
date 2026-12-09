import { onScopeDispose, shallowRef, type ComputedRef, type ShallowRef } from "vue";
import { computed } from "vue";
import type { UserProfile } from "@eye/shared";
import { me, onAuthChange } from "@/core/auth";

/** 当前登录的人的资料，响应式的；没登录是 null。登录状态或资料变了（core/auth 的 setMe）就跟着换 */
export function useMe(): ShallowRef<UserProfile | null> {
  // 每个用到它的地方各留一份：在页面里调用的时候启动流程已经走完，me() 是就绪的
  const user = shallowRef<UserProfile | null>(me()?.user ?? null);
  const off = onAuthChange(() => {
    user.value = me()?.user ?? null;
  });
  onScopeDispose(off);
  return user;
}

/** 头像圆点里的那一个字：昵称的首字，没有昵称就用邮箱的首字母 */
export function useInitial(): ComputedRef<string> {
  const current = useMe();
  return computed(() => current.value?.nickname?.trim().charAt(0) || current.value?.email.charAt(0).toUpperCase() || "");
}

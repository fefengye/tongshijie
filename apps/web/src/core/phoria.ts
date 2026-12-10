import { PHORIA_NAMES, type Phoria, type UserProfile } from "@eye/shared";

/** 「还没确定」在按钮组里和资料里的叫法：按钮组用它，资料里是 null */
export const UNSET = "unset";

/** 隐斜类型的三种选择：外隐斜、内隐斜，或者还没确定 */
export type PhoriaChoice = Phoria | typeof UNSET;

/** 这个人的隐斜类型。资料里是 null 就是还没确定 */
export function phoriaOf(user: Pick<UserProfile, "phoria"> | null | undefined): PhoriaChoice {
  return user?.phoria ?? UNSET;
}

/** 「外隐斜重点」这类标题里的那几个字。还没确定时写「练习」 */
export function phoriaName(choice: PhoriaChoice): string {
  return choice === UNSET ? "练习" : PHORIA_NAMES[choice];
}

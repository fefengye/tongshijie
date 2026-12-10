import { toast } from "vue-sonner";

/** 某一页的代码没取到（断网，或者服务器更新过、旧页面还在开着）：告诉用户刷新。其它的错误不归它管 */
export function reportLoadError(err: unknown): void {
  if (/dynamically imported module|Loading chunk|module script failed/i.test(String((err as Error | null | undefined)?.message))) toast.error("页面没加载出来，请刷新后重试");
}

import { ref, type Ref } from "vue";
import { toast } from "vue-sonner";
import { ApiError, messageOf } from "@/core/api";

/**
 * 一个会失败的按钮动作（保存、退出登录……）。
 * - 忙的时候 busy 为 true：按钮拿它禁用自己，并把文字换成「请稍候…」
 * - 出错时：接口指明了哪个输入框有问题，就写到 fields 里（{ 字段: 提示 }，显示在那个输入框下面）；
 *   其余的浮一条红色提示
 * 返回是否成功。
 *
 * @param fields 存字段提示的地方，省略表示这个动作没有要标注的输入框
 * @param names fields 里认得的字段名。接口报了这里没有的字段时，提示照浮出来，不悄悄丢掉
 */
export function useAction(fields?: Ref<Record<string, string>>, names: ReadonlyArray<string> = []) {
  const busy = ref(false);

  async function run(fn: () => Promise<void>): Promise<boolean> {
    busy.value = true;
    try {
      await fn();
      return true;
    } catch (err) {
      const reported = err instanceof ApiError ? err.fields : {};
      const known = fields && Object.keys(reported).length > 0 && Object.keys(reported).every((k) => names.includes(k));
      if (fields) fields.value = known ? { ...reported } : {};
      if (!known) toast.error(messageOf(err));
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { busy, run };
}

/** 只显示一次的提示：存一下，下一页读走后清掉。用来在页面跳转之间带一句话 */

const KEY = "eye-exercise/flash";

export function flash(text: string): void {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // 存储不可用就不提示了
  }
}

export function takeFlash(): string | null {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}

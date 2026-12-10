import { vi } from "vitest";

/** node 里没有 document：画面下面要放按钮、滑块的游戏，在测试里先用这个顶上（见 dom.ts 的 h）。
 *  造出来的元素只管能挂上去，用完 vi.unstubAllGlobals() 还原 */
export function stubDom(): void {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  });
  vi.stubGlobal("document", { createElement: () => ({ className: "", append() {}, addEventListener() {}, setAttribute() {} }) });
  vi.stubGlobal("Node", class {});
}

import { h } from "./dom";
import { authCard } from "./parts";

/** 连不上服务器时显示的整页提示 */
export function renderOffline(root: HTMLElement, retry: () => void): void {
  root.replaceChildren(offlineCard(retry));
  document.title = "连不上服务器 · 眼睛练习";
}

export function offlineCard(retry: () => void): HTMLElement {
  return authCard(
    "连不上服务器",
    "页面需要连上服务端才能使用。请确认服务已经启动（开发时在仓库根目录运行 pnpm dev），然后重试。",
    h("button", { class: "btn primary lg block", type: "button", onclick: retry }, "重试"),
  );
}

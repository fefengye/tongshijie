import { h } from "./dom";
import { mascot } from "./mascot";

/** 连不上服务器时显示的整页提示：和登录页一样的一张居中卡片（顶部吉祥物、站名和标题），里面一个「重试」 */
export function renderOffline(root: HTMLElement, retry: () => void): void {
  root.replaceChildren(
    h(
      "div",
      { class: "page auth-page" },
      h(
        "div",
        { class: "auth-card" },
        h(
          "div",
          { class: "auth-head" },
          mascot(96, "mascot-auth"),
          h(
            "div",
            null,
            h("div", { class: "auth-brand" }, h("span", { class: "brand-mark", "aria-hidden": "true" }), h("b", null, "眼睛练习")),
            h("h1", { class: "auth-title" }, "连不上服务器"),
          ),
        ),
        h("p", { class: "page-lede" }, "页面需要连上服务端才能使用。请确认服务已经启动（开发时在仓库根目录运行 pnpm dev），然后重试。"),
        h("button", { class: "btn primary block", type: "button", onclick: retry }, "重试"),
      ),
    ),
  );
  document.title = "连不上服务器 · 眼睛练习";
}

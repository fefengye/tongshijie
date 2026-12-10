import { h } from "./dom";

/** 左上角的站标，点了回首页 */
export function brandLink(href: string): HTMLElement {
  return h(
    "a",
    { class: "brand", href, "aria-label": "眼睛练习 首页" },
    h("span", { class: "brand-mark", "aria-hidden": "true" }),
    h("span", { class: "brand-text" }, h("b", null, "眼睛练习"), h("small", null, "同时视 · 融合 · 立体视")),
  );
}

/** 免责声明的第一句。页脚和首页结尾的号召下面用的都是它 */
export const DISCLAIMER = "本站是视觉训练的辅助工具，不能替代眼科或视光医师的诊断和治疗。";

/** 页脚的免责声明。about 为 true 时末尾多一个回首页的「关于本站」链接 */
export function footer(opts: { about?: boolean } = {}): HTMLElement {
  return h(
    "footer",
    { class: "footer" },
    h("p", null, DISCLAIMER, "训练中出现持续复视、头痛或恶心，请停练并就诊。"),
    h(
      "p",
      null,
      "红蓝眼镜分眼呈现 · 数据保存在服务器，仅本人账号可查看",
      opts.about ? h("span", null, " · ", h("a", { href: "#/home" }, "关于本站")) : null,
    ),
  );
}

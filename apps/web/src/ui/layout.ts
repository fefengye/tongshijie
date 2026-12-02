import { Anaglyph, eyeColor } from "../core/anaglyph";
import type { Settings } from "../core/settings";
import { h } from "./dom";

export type NavKey = "" | "plan" | "guide" | "records" | "account";

export function header(active: NavKey): HTMLElement {
  const link = (key: NavKey, href: string, label: string) =>
    h("a", { class: `nav-link${active === key ? " active" : ""}`, href }, label);
  // 白底通栏的是 header，里面的 .topbar-inner 才是和大厅同宽的内容区
  return h(
    "header",
    { class: "topbar" },
    h(
      "div",
      { class: "topbar-inner" },
      h(
        "a",
        { class: "brand", href: "#/", "aria-label": "眼睛练习 首页" },
        h("span", { class: "brand-mark", "aria-hidden": "true" }),
        h("span", { class: "brand-text" }, h("b", null, "眼睛练习"), h("small", null, "同时视 · 融合 · 立体视")),
      ),
      h(
        "nav",
        { class: "nav" },
        link("plan", "#/plan", "计划"),
        link("records", "#/records", "训练记录"),
        link("guide", "#/guide", "使用指南"),
        link("account", "#/account", "我的"),
      ),
    ),
  );
}

export function footer(): HTMLElement {
  return h(
    "footer",
    { class: "footer" },
    h("p", null, "本站是视觉训练的辅助工具，不能替代眼科或视光医师的诊断和治疗。训练中出现持续复视、头痛或恶心，请停练并就诊。"),
    h("p", null, "红蓝眼镜分眼呈现 · 数据保存在服务器，仅本人账号可查看"),
  );
}

/** 按当前设置建一个分眼渲染的画布。显示尺寸交给 CSS，这里只管分辨率 */
export function makeAnaglyph(cls: string, w: number, hgt: number, settings: Settings, dpr = Math.min(window.devicePixelRatio || 1, 2)): Anaglyph {
  const canvas = h("canvas", { class: cls });
  const eyes = new Anaglyph(canvas, w, hgt, { left: eyeColor("left", settings), right: eyeColor("right", settings) }, dpr);
  canvas.style.removeProperty("width");
  canvas.style.removeProperty("height");
  return eyes;
}

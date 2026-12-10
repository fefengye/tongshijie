import { fmtMinutes } from "../core/format";
import type { Settings } from "../core/settings";
import { now } from "../core/stats";
import { FEATURE, THUMB, paintThumb, startDemo } from "../games/preview";
import type { GameDef } from "../games/types";
import { h } from "./dom";

/** 游戏卡片顶上的预览图：由游戏自己的代码现场画，和真实画面一致 */
function gameThumb(def: GameDef, size: { w: number; h: number }): HTMLCanvasElement {
  const canvas = h("canvas", { class: "thumb-canvas" });
  paintThumb(canvas, def, size);
  return canvas;
}

/**
 * 游戏卡片。大厅已经迁到 Vue（pages/hub），这里只剩首页还在用，等首页迁走就删。
 * opts 是给首页用的：href 是点进去的地址，go 是入口上的字；
 * plain 表示不显示最好成绩和外隐斜的提示，那些是给已经开始练的人看的。
 */
export function card(def: GameDef, featured: boolean, opts: { href?: string; go?: string; plain?: boolean } = {}): HTMLElement {
  const size = featured ? FEATURE : THUMB;
  const best = !opts.plain && def.best ? now.bestOf(def.id, def.best.key, def.best.dir) : null;
  return h(
    "article",
    { class: `card${featured ? " featured" : ""}`, "data-cat": def.category },
    h(
      "a",
      { class: "card-link", href: opts.href ?? `#/play/${def.id}` },
      h("div", { class: "thumb" }, gameThumb(def, size)),
      h(
        "div",
        { class: "card-body" },
        h("div", { class: "card-lead" }, h("div", { class: "card-head" }, h("h3", null, def.name), def.classic ? h("span", { class: "badge" }, "经典") : null)),
        h(
          "div",
          { class: "card-text" },
          h("p", { class: "blurb" }, def.blurb),
          !opts.plain && featured && def.tip ? h("p", { class: "card-tip" }, def.tip) : null,
          best !== null && def.best ? h("p", { class: "card-best" }, def.best.label, " ", h("b", null, def.best.format(best))) : null,
        ),
        // 底部一行只放两头的两个信息，窄卡片也放得下
        h("div", { class: "card-meta" }, h("span", null, `约 ${fmtMinutes(def.seconds)}`), h("span", { class: "go" }, opts.go ?? "开始 →")),
      ),
    ),
  );
}

/** 老虎慢慢进出笼子的小动画，放在首屏的演示图里。大厅已经迁到 Vue，这里只剩首页在用 */
export function heroDemo(settings: Settings): { canvas: HTMLCanvasElement; stop: () => void } {
  const canvas = h("canvas", { class: "hero-canvas" });
  return { canvas, stop: startDemo(canvas, settings) };
}

import { me } from "../core/auth";
import { flash, takeFlash } from "../core/flash";
import { fmtAmount, fmtArcsec, fmtMinutes } from "../core/format";
import { importAskedKey, importLegacy, legacyImportable } from "../core/legacyImport";
import { eyeOffsets } from "../core/optics";
import { pendingCount, rejectedCount } from "../core/recorder";
import { currentPlan } from "../core/plans";
import { Rng } from "../core/rng";
import { navigate } from "../core/router";
import { loadSettings, type Settings } from "../core/settings";
import { lastRange, loadStats, minutesOfLastDays, now, streakOf, stats } from "../core/stats";
import { GAMES, findGame } from "../games/registry";
import { cage, tiger } from "../games/draw";
import { CATEGORIES, CATEGORY_NAMES, type Category, type GameDef } from "../games/types";
import { h } from "./dom";
import { footer, header, makeAnaglyph } from "./layout";
import { act, note } from "./parts";
import { mascot } from "./mascot";
import { todayCall } from "../composables/todayCall";

/** 普通卡片的缩略图是竖版（宽 152、高约 250），大卡片的是横幅大图（约 16:7） */
const THUMB = { w: 190, h: 250 };
const FEATURE = { w: 800, h: 350 };
const STEREO_GAMES = ["near-balls", "hidden-e", "ring-depth"];

function seedOf(id: string): number {
  let s = 7;
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return s;
}

/** 游戏卡片顶上的预览图：由游戏自己的代码现场画，和真实画面一致 */
function gameThumb(def: GameDef, size: { w: number; h: number }): HTMLCanvasElement {
  // 用 2 倍分辨率出图，再由 CSS 缩进去，线条和文字更干净
  const eyes = makeAnaglyph("thumb-canvas", size.w, size.h, loadSettings(), 2);
  def.preview(eyes, size.w, size.h, new Rng(seedOf(def.id)));
  return eyes.canvas;
}

/**
 * 游戏卡片。opts 是给首页用的：href 是点进去的地址，go 是入口上的字；
 * plain 表示不显示最好成绩和外隐斜的提示，那些是给已经开始练的人看的。
 */
export function card(def: GameDef, featured: boolean, opts: { href?: string; go?: string; plain?: boolean } = {}): HTMLElement {
  const size = featured ? FEATURE : THUMB;
  const best = !opts.plain && def.best ? now.bestOf(def.id, def.best.key, def.best.dir) : null;
  const search = `${def.name} ${def.en} ${def.blurb}`.toLowerCase();
  return h(
    "article",
    { class: `card${featured ? " featured" : ""}`, "data-cat": def.category, "data-search": search },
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

/** 老虎慢慢进出笼子的小动画：戴上眼镜能看到它在笼子前后移动。放在"今天"卡片的顶上，首页也用它 */
export function heroDemo(settings: Settings): { canvas: HTMLCanvasElement; stop: () => void } {
  const w = 620;
  const hgt = 210;
  const eyes = makeAnaglyph("hero-canvas", w, hgt, settings, 2);
  const tigerEye = settings.redEye;
  const other = tigerEye === "left" ? "right" : "left";
  const draw = (offset: number) => {
    const o = eyeOffsets(offset);
    const p = eyes.painter();
    eyes.clear();
    p.add(tigerEye, o[tigerEye], (ctx) => {
      ctx.translate(w / 2 - 40, hgt / 2 + 8);
      ctx.scale(0.62, 0.62);
      tiger(ctx);
    });
    p.add(other, o[other], (ctx) => {
      ctx.translate(w / 2 - 40, hgt / 2 + 8);
      ctx.scale(0.78, 0.78);
      cage(ctx, 400, 230, 8);
    });
    p.flush();
  };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    draw(0);
    return { canvas: eyes.canvas, stop: () => {} };
  }
  let raf = 0;
  let last = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (now - last < 48) return;
    last = now;
    draw(Math.sin(now / 1500) * 30);
  };
  raf = requestAnimationFrame(frame);
  return { canvas: eyes.canvas, stop: () => cancelAnimationFrame(raf) };
}

/** 现在的水平：清晰单视的范围和立体视锐。放在首屏左栏、按钮的下面 */
function vitals(): HTMLElement {
  const range = lastRange(stats());
  const stereo = now.bestStereo(STEREO_GAMES);
  const rangeText = range ? `散开 ${fmtAmount(range.bi, 0)} ～ 集合 ${fmtAmount(range.bo, 0)}` : "还没测过";
  const stereoText = stereo !== null ? `${fmtArcsec(stereo)}` : "还没测过";
  return h(
    "dl",
    { class: "vitals" },
    h("div", null, h("dt", null, "清晰单视范围"), h("dd", null, rangeText)),
    h("div", null, h("dt", null, "立体视锐"), h("dd", null, stereoText)),
  );
}

/** 今天练了多少、连续几天，以及进行中的计划今天练到哪了。顶上是红蓝演示图 */
function todayCard(demo: HTMLCanvasElement): HTMLElement {
  const today = minutesOfLastDays(stats(), 1);
  const cur = currentPlan();

  let planBlock: Node | null;
  if (!cur) {
    planBlock = h(
      "div",
      { class: "plan" },
      h("div", { class: "plan-head" }, h("h2", null, "还没有进行中的计划")),
      h("p", { class: "plan-blurb" }, "排一份每天练什么：从游戏里挑几项排好顺序，定好每周练几天、每天几遍。"),
      h("a", { class: "btn primary block", href: "#/plan" }, "制定训练计划"),
    );
  } else {
    const { plan, today: progress } = cur;
    const call = todayCall(cur);
    const minutes = plan.steps.reduce((sum, s) => sum + (findGame(s.gameId)?.seconds ?? 0), 0) * plan.perDay;
    planBlock = h(
      "div",
      { class: "plan" },
      h("div", { class: "plan-head" }, h("h2", null, plan.name), h("span", null, `第 ${plan.seq} 阶段 · 约 ${fmtMinutes(minutes)}`)),
      h(
        "ol",
        null,
        ...plan.steps.map((s, i) => {
          const g = findGame(s.gameId);
          if (!g) return null;
          const count = progress.stepCounts[i] ?? 0;
          const done = count >= progress.perDay;
          return h(
            "li",
            { class: done ? "done" : "" },
            h(
              "a",
              { href: `#/play/${s.gameId}?plan=${plan.id}&step=${i}` },
              h("i", null, plan.perDay > 1 ? `${Math.min(count, progress.perDay)}/${progress.perDay}` : done ? "✓" : String(i + 1)),
              h("span", { class: "plan-name" }, g.name, s.load ? h("span", { class: "tag plan" }, `负荷 +${s.load}Δ`) : null),
              h("span", { class: "plan-cat" }, CATEGORY_NAMES[g.category]),
              h("span", { class: "plan-min" }, fmtMinutes(g.seconds)),
            ),
          );
        }),
      ),
      h("p", { class: "plan-blurb" }, call.note),
      call.href ? h("a", { class: "btn primary block", href: call.href }, call.label) : null,
    );
  }

  return h(
    "aside",
    { class: "today" },
    h("div", { class: "today-demo" }, demo, h("p", { class: "demo-cap" }, "戴上眼镜看：老虎会在笼子里外移动")),
    h(
      "div",
      { class: "today-body" },
      h(
        "div",
        { class: "today-top" },
        h("div", null, h("span", { class: "eyebrow" }, "今天已练"), h("div", { class: "big-num" }, String(today), h("small", null, "分钟"))),
        h("div", { class: "streak" }, h("b", null, String(streakOf(stats()))), h("span", null, "天连续")),
      ),
      planBlock,
    ),
  );
}

/** 大厅顶部的提示：上一页留下的一句话、还没上传的记录、旧版本记录的导入 */
function notices(): HTMLElement | null {
  const items: Array<Node | null> = [];
  const message = takeFlash();
  if (message) items.push(h("p", { class: "notice-banner ok" }, message));

  const user = me()?.user;
  if (user) {
    const waiting = pendingCount(user.id);
    if (waiting) items.push(h("p", { class: "notice-banner" }, `有 ${waiting} 场成绩还没上传到账号，联网后自动上传。`));
    const rejected = rejectedCount();
    if (rejected) items.push(h("p", { class: "notice-banner bad" }, `有 ${rejected} 条记录服务器无法接收，已保留在本机。`));

    const importable = legacyImportable();
    if (importable.length && !localStorage.getItem(importAskedKey(user.id))) {
      const status = note();
      const accept = h(
        "button",
        {
          class: "btn small",
          type: "button",
          onclick: () =>
            void act(accept, status, {}, async () => {
              const n = await importLegacy();
              // 导入的记录不在刚才的汇总里，重取一次大厅的数字才是新的
              await loadStats();
              flash(`已把 ${n} 条旧记录导入账号`);
              navigate("#/");
            }),
        },
        "导入",
      );
      const decline = h(
        "button",
        {
          class: "btn small",
          type: "button",
          onclick: () => {
            localStorage.setItem(importAskedKey(user.id), "1");
            navigate("#/");
          },
        },
        "不用了",
      );
      items.push(
        h(
          "div",
          { class: "notice-banner action" },
          h("p", null, `这台设备上还有旧版本存在本机的 ${importable.length} 条训练记录。要导入到当前账号吗？`),
          h("div", { class: "notice-actions" }, accept, decline),
          status.el,
        ),
      );
    }
  }
  return items.length ? h("div", { class: "notices" }, ...items) : null;
}

export function renderHub(root: HTMLElement): () => void {
  const settings = loadSettings();
  const current = currentPlan();
  const planCall = current ? todayCall(current) : null;
  const demo = heroDemo(settings);

  const search = h("input", { class: "search", type: "search", placeholder: "找游戏：名称或玩法", "aria-label": "搜索游戏" });
  const chips: HTMLElement[] = [];
  let cat: Category | "all" = "all";

  const apply = () => {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    for (const el of Array.from(root.querySelectorAll<HTMLElement>(".card"))) {
      const show = (cat === "all" || el.dataset.cat === cat) && (!q || (el.dataset.search ?? "").includes(q));
      el.hidden = !show;
      if (show) visible++;
    }
    for (const sec of Array.from(root.querySelectorAll<HTMLElement>(".category"))) {
      sec.hidden = !Array.from(sec.querySelectorAll<HTMLElement>(".card")).some((c) => !c.hidden);
    }
    root.querySelector<HTMLElement>(".empty")?.classList.toggle("show", visible === 0);
  };

  const filterBar = h(
    "div",
    { class: "toolbar" },
    h(
      "div",
      { class: "chips", role: "tablist" },
      ...(["all", ...CATEGORIES.map((c) => c.id)] as const).map((id) => {
        const label = id === "all" ? "全部" : CATEGORY_NAMES[id];
        const chip = h("button", { class: "chip", type: "button", role: "tab", onclick: () => {
          cat = id;
          for (const c of chips) c.classList.toggle("active", c === chip);
          apply();
        } }, label);
        if (id === "all") chip.classList.add("active");
        chips.push(chip);
        return chip;
      }),
    ),
    search,
  );
  search.addEventListener("input", apply);

  const sections = CATEGORIES.map((c) =>
    h(
      "section",
      { class: "category", id: c.id },
      h("header", { class: "cat-head" }, h("h2", null, c.name), h("p", null, c.line)),
      h("div", { class: "grid" }, ...GAMES.filter((g) => g.category === c.id).map((g, n) => card(g, n === 0))),
    ),
  );

  const hero = h(
    "section",
    { class: "hero" },
    h(
      "div",
      { class: "hero-copy" },
      // 吉祥物站在标题旁边
      h(
        "div",
        { class: "hero-lead" },
        mascot(128, "mascot-hero"),
        h("div", null, h("p", { class: "eyebrow" }, "三级视功能 · 自助训练"), h("h1", null, "两只眼睛，", h("br"), "一起看清楚。")),
      ),
      h("p", { class: "lede" }, "戴上红蓝眼镜，从同时视、双眼融合练到立体视，每天十来分钟。", settings.ready ? "" : "第一次用，先花一分钟完成「我的」里的本机设置。"),
      h(
        "div",
        { class: "hero-actions" },
        h("a", { class: "btn primary lg", href: planCall ? planCall.startHref : "#/plan" }, planCall ? planCall.startLabel : "制定训练计划"),
        h("a", { class: "btn lg", href: settings.ready ? "#/guide" : "#/account/device" }, settings.ready ? "怎么练" : "先去准备"),
      ),
      vitals(),
    ),
    todayCard(demo.canvas),
  );

  root.append(
    header(""),
    h(
      "div",
      { class: "page" },
      notices(),
      // 首屏占满一屏；筛选条和游戏列表排在它下面
      h("main", { class: "hub-main" }, hero, filterBar, ...sections, h("p", { class: "empty" }, "没有匹配的游戏，换个关键词试试。")),
      footer({ about: true }),
    ),
  );
  document.title = "眼睛练习 · 三级视训练";
  return demo.stop;
}

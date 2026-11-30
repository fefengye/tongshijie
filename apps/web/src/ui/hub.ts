import { eyeOffsets } from "../core/optics";
import { fmtAmount, fmtArcsec, fmtMinutes } from "../core/format";
import { Rng } from "../core/rng";
import { loadSettings, type Settings } from "../core/settings";
import { bestMetric, dayKey, loadSessions, minutesOn, streak, type Session } from "../core/storage";
import { GAME_NAMES, GAMES } from "../games/registry";
import { findPlan } from "../games/plan";
import { cage, tiger } from "../games/draw";
import { CATEGORIES, CATEGORY_NAMES, type Category, type GameDef } from "../games/types";
import { h } from "./dom";
import { footer, header, makeAnaglyph } from "./layout";

/** 普通卡片的缩略图是竖版（宽 152、高约 250），大卡片的是横幅大图（约 16:7） */
const THUMB = { w: 190, h: 250 };
const FEATURE = { w: 800, h: 350 };
const STEREO_GAMES = ["near-balls", "hidden-e", "ring-depth"];

function seedOf(id: string): number {
  let s = 7;
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return s;
}

function card(def: GameDef, featured: boolean, sessions: Session[]): HTMLElement {
  const size = featured ? FEATURE : THUMB;
  // 用 2 倍分辨率出图，再由 CSS 缩进去，线条和文字更干净
  const eyes = makeAnaglyph("thumb-canvas", size.w, size.h, loadSettings(), 2);
  def.preview(eyes, size.w, size.h, new Rng(seedOf(def.id)));
  const best = def.best ? bestMetric(sessions, def.id, def.best.key, def.best.dir) : null;
  const search = `${def.name} ${def.en} ${def.blurb}`.toLowerCase();
  return h(
    "article",
    { class: `card${featured ? " featured" : ""}`, "data-cat": def.category, "data-search": search },
    h(
      "a",
      { class: "card-link", href: `#/play/${def.id}` },
      h("div", { class: "thumb" }, eyes.canvas),
      h(
        "div",
        { class: "card-body" },
        h(
          "div",
          { class: "card-lead" },
          h("div", { class: "card-head" }, h("h3", null, def.name), def.classic ? h("span", { class: "badge" }, "经典") : null),
          h("p", { class: "en" }, def.en),
        ),
        h(
          "div",
          { class: "card-text" },
          h("p", { class: "blurb" }, def.blurb),
          featured && def.tip ? h("p", { class: "card-tip" }, def.tip) : null,
        ),
        h(
          "div",
          { class: "card-meta" },
          h("span", null, `约 ${fmtMinutes(def.seconds)}`),
          best !== null && def.best ? h("span", { class: "best" }, `${def.best.label} `, h("b", null, def.best.format(best))) : null,
          h("span", { class: "go" }, "开始 →"),
        ),
      ),
    ),
  );
}

/** 老虎慢慢进出笼子的小动画：戴上眼镜能看到它在笼子前后移动 */
function heroDemo(settings: Settings): { canvas: HTMLCanvasElement; stop: () => void } {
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

function todayCard(sessions: Session[], planId: string): HTMLElement {
  const plan = findPlan(planId);
  const today = minutesOn(sessions, dayKey());
  const doneToday = (id: string) => sessions.some((s) => s.gameId === id && dayKey(s.at) === dayKey());
  const range = sessions.findLast((s) => s.gameId === "vergence-range");
  const stereo = sessions
    .filter((s) => STEREO_GAMES.includes(s.gameId) && (s.metrics.threshold ?? 0) > 0)
    .map((s) => s.metrics.threshold);
  const rangeText = range ? `散开 ${fmtAmount(range.metrics.bi ?? 0, 0)} ～ 集合 ${fmtAmount(range.metrics.bo ?? 0, 0)}` : "还没测过";
  const stereoText = stereo.length ? `${fmtArcsec(Math.min(...stereo))}` : "还没测过";
  const steps = plan ? plan.steps : [];
  const total = steps.reduce((sum, id) => sum + (GAMES.find((g) => g.id === id)?.seconds ?? 0), 0);
  const firstPending = steps.findIndex((id) => !doneToday(id));
  const resume = firstPending < 0 ? 0 : firstPending;

  return h(
    "aside",
    { class: "today" },
    h(
      "div",
      { class: "today-top" },
      h("div", null, h("span", { class: "eyebrow" }, "今天已练"), h("div", { class: "big-num" }, String(Math.floor(today)), h("small", null, "分钟"))),
      h("div", { class: "streak" }, h("b", null, String(streak(sessions))), h("span", null, "天连续")),
    ),
    plan
      ? h(
          "div",
          { class: "plan" },
          h("div", { class: "plan-head" }, h("h2", null, plan.name), h("span", null, `约 ${fmtMinutes(total)}`)),
          h("p", { class: "plan-blurb" }, plan.blurb),
          h(
            "ol",
            null,
            ...steps.map((id, i) => {
              const g = GAMES.find((x) => x.id === id);
              if (!g) return null;
              return h(
                "li",
                { class: doneToday(id) ? "done" : "" },
                h(
                  "a",
                  { href: `#/play/${id}?plan=${plan.id}&step=${i}` },
                  h("i", null, doneToday(id) ? "✓" : String(i + 1)),
                  h("span", { class: "plan-name" }, g.name),
                  h("span", { class: "plan-cat" }, CATEGORY_NAMES[g.category]),
                  h("span", { class: "plan-min" }, fmtMinutes(g.seconds)),
                ),
              );
            }),
          ),
          h(
            "a",
            { class: "btn primary block", href: `#/play/${steps[resume]}?plan=${plan.id}&step=${resume}` },
            firstPending < 0 ? "今天的流程已完成，再练一轮" : firstPending === 0 ? "开始今日训练" : `接着练：${GAME_NAMES[steps[resume]]}`,
          ),
        )
      : null,
    h(
      "dl",
      { class: "vitals" },
      h("div", null, h("dt", null, "清晰单视范围"), h("dd", null, rangeText)),
      h("div", null, h("dt", null, "立体视锐"), h("dd", null, stereoText)),
    ),
  );
}

export function renderHub(root: HTMLElement): () => void {
  const settings = loadSettings();
  const sessions = loadSessions();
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

  const sections = CATEGORIES.map((c, i) =>
    h(
      "section",
      { class: "category", id: c.id },
      h(
        "header",
        { class: "cat-head" },
        h("span", { class: "cat-index" }, String(i + 1).padStart(2, "0")),
        h("div", null, h("h2", null, c.name, h("small", null, c.en)), h("p", null, c.line)),
      ),
      h("div", { class: "grid" }, ...GAMES.filter((g) => g.category === c.id).map((g, n) => card(g, n === 0, sessions))),
    ),
  );

  const hero = h(
    "section",
    { class: "hero" },
    h(
      "div",
      { class: "hero-copy" },
      h("p", { class: "eyebrow" }, "三级视功能 · 自助训练"),
      h("h1", null, "两只眼睛，", h("br"), "一起看清楚。"),
      h("p", { class: "lede" }, "戴上红蓝眼镜，从同时视、双眼融合练到立体视，每天十来分钟。", settings.ready ? "" : "第一次用，先花一分钟完成设置里的三项准备。"),
      h(
        "div",
        { class: "hero-actions" },
        h("a", { class: "btn primary lg", href: "#/play/trace-lines?plan=exo&step=0" }, "开始今日训练"),
        h("a", { class: "btn lg", href: settings.ready ? "#/guide" : "#/settings" }, settings.ready ? "怎么练" : "先去准备"),
      ),
      h("div", { class: "hero-demo" }, demo.canvas, h("span", { class: "demo-cap" }, "戴上眼镜看：老虎会在笼子里外移动")),
    ),
    todayCard(sessions, "exo"),
  );

  root.append(
    h("div", { class: "page" }, header(""), hero, filterBar, h("main", { class: "games" }, ...sections, h("p", { class: "empty" }, "没有匹配的游戏，换个关键词试试。")), footer()),
  );
  document.title = "眼睛练习 · 三级视训练";
  return demo.stop;
}

import type { SeriesPoint, SessionView, Stats } from "@eye/shared";
import { client, request } from "../core/api";
import { fmtDate, fmtMinutes } from "../core/format";
import { daysBefore, localDateOf } from "../core/storage";
import { minutesOfLastDays, stats, streakOf } from "../core/stats";
import { GAMES, findGame } from "../games/registry";
import { h } from "./dom";
import { footer, header } from "./layout";

/** 走势图的配色：网格线和坐标文字是灰色，数据线是蓝色和深灰，和样式表里的主色、次要文字一致。
 *  画布读不到样式表里的变量，改配色时要一起改 */
const GRID = "#e3e7ed";
const AXIS = "#4f5b6b";
const BLUE = "#2563eb";
const GRAY = "#64748b";
const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

interface Series {
  label: string;
  color: string;
  points: Array<[at: number, value: number]>;
}

/**
 * 简单的趋势折线图：横轴时间，纵轴数值。
 * width 是实际的显示宽度：按它来画，图上的字才是原字号，不会被缩小。
 */
function trend(width: number, series: Series[], lowerIsBetter = false): HTMLCanvasElement | null {
  const points = series.flatMap((s) => s.points);
  if (points.length === 0) return null;
  const w = Math.max(320, Math.round(width));
  const hgt = 240;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = h("canvas", { class: "trend-canvas", width: Math.round(w * dpr), height: Math.round(hgt * dpr) });
  // 显示尺寸交给 CSS（宽度 100%），否则会把网格的一列撑宽
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  const pad = { l: 56, r: 136, t: 16, b: 40 };
  const times = points.map((p) => p[0]);
  const vals = points.map((p) => p[1]);
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  let v0 = Math.min(...vals);
  let v1 = Math.max(...vals);
  if (v1 - v0 < 1e-6) {
    v1 = v0 + (lowerIsBetter ? 0 : 1);
    v0 = Math.max(0, v0 - (lowerIsBetter ? 1 : 0));
  }
  const span = v1 - v0;
  v0 = Math.max(0, v0 - span * 0.12);
  v1 += span * 0.12;
  const X = (t: number) => pad.l + ((t - t0) / Math.max(1, t1 - t0)) * (w - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - v0) / (v1 - v0)) * (hgt - pad.t - pad.b);

  ctx.strokeStyle = GRID;
  ctx.fillStyle = AXIS;
  ctx.font = `400 16px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const v = v0 + ((v1 - v0) * i) / 3;
    const y = Y(v);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillText(v.toFixed(v1 < 10 ? 1 : 0), pad.l - 8, y);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(fmtDate(t0).slice(0, 5), pad.l, hgt - 32);
  ctx.textAlign = "right";
  ctx.fillText(fmtDate(t1).slice(0, 5), w - pad.r, hgt - 32);

  for (const s of series) {
    if (!s.points.length) continue;
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    if (s.points.length > 1) {
      ctx.beginPath();
      s.points.forEach(([t, v], i) => (i === 0 ? ctx.moveTo(X(t), Y(v)) : ctx.lineTo(X(t), Y(v))));
      ctx.stroke();
    }
    for (const [t, v] of s.points) {
      ctx.beginPath();
      ctx.arc(X(t), Y(v), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const [lt, lv] = s.points[s.points.length - 1];
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(`${s.label} ${v1 < 10 ? lv.toFixed(1) : Math.round(lv)}`, X(lt) + 8, Y(lv));
  }
  return canvas;
}

/** 一张走势图卡片。图稍后才画进来：draw 拿到这一格的宽度，返回画布 */
function trendCard(title: string, note: string, empty: string): { section: HTMLElement; fill: (draw: (width: number) => HTMLCanvasElement | null) => void } {
  const host = h("div", { class: "trend-host" });
  return {
    section: h("section", { class: "panel trend" }, h("h2", null, title), h("p", { class: "panel-note" }, note), host),
    fill: (draw) => host.replaceChildren(draw(host.clientWidth) ?? h("p", { class: "empty-line" }, empty)),
  };
}

/** 服务器给的点 → 画图用的 [时间, 数值]。positive 时去掉 0（没测出来） */
const toPoints = (points: SeriesPoint[], positive = false): Array<[number, number]> =>
  points.filter((p) => !positive || p.value > 0).map((p) => [p.at, p.value]);

/** 最近若干天，一格一天。颜色深浅表示当天练了几场 */
function dayStrip(all: Stats | null, days = 30): HTMLElement {
  const today = localDateOf();
  const cells = Array.from({ length: days }, (_, i) => {
    const date = daysBefore(today, days - 1 - i);
    const n = all?.perDay[date]?.count ?? 0;
    const level = n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3;
    return h("span", { class: `day-cell l${level}`, title: `${date}：${n ? `练了 ${n} 场` : "没练"}` });
  });
  const swatch = (level: number, label: string) => h("span", { class: "day-legend-item" }, h("i", { class: `day-cell l${level}` }), label);
  return h(
    "section",
    { class: "panel" },
    h("h2", null, `最近 ${days} 天`, h("small", null, "一格一天")),
    h("div", { class: "day-strip" }, ...cells),
    h("div", { class: "day-legend" }, swatch(0, "没练"), swatch(1, "1 场"), swatch(2, "2 场"), swatch(3, "3 场以上")),
  );
}

function metricLine(session: SessionView): string {
  const def = findGame(session.gameId);
  if (!def?.result) return "";
  return def
    .result(session.metrics)
    .map((r) => `${r.label} ${r.value}`)
    .join(" · ");
}

const tag = (text: string, tone = "") => h("span", { class: `tag ${tone}`.trim() }, text);

/** 这一场是什么性质的练习 */
function tags(session: SessionView): HTMLElement {
  return h(
    "span",
    { class: "tags" },
    session.early ? tag("提前结束", "warn") : null,
    tag(session.planId ? "计划内" : "自由练习", session.planId ? "plan" : ""),
    session.imported ? tag("导入") : null,
  );
}

type Kind = "all" | "plan" | "free";

export function renderRecords(root: HTMLElement, stale: () => boolean): void {
  const all = stats();
  const tile = (label: string, value: string, unit = "") =>
    h("div", { class: "tile" }, h("span", { class: "eyebrow" }, label), h("div", { class: "tile-value" }, value, unit ? h("small", null, unit) : null));

  const tiles = h(
    "div",
    { class: "tiles" },
    tile("总次数", String(all?.count ?? 0), "次"),
    tile("累计", String(Math.round((all?.seconds ?? 0) / 60)), "分钟"),
    tile("连续", String(streakOf(all)), "天"),
    tile("今天", String(minutesOfLastDays(all, 1)), "分钟"),
    h("div", { class: "tile wide" }, h("span", { class: "eyebrow" }, "近 7 天"), h("div", { class: "tile-value" }, String(minutesOfLastDays(all, 7)), h("small", null, "分钟"))),
  );

  // ---- 记录列表：筛选 + 加载更多 ----
  let rows: SessionView[] = [];
  let next: string | null = null;
  let busy = false;
  const filters = { game: "", kind: "all" as Kind };
  const tbody = h("tbody");
  const status = h("p", { class: "notice" });
  const more = h("button", { class: "btn", type: "button" }, "加载更多");
  const count = h("small");

  const renderRows = () => {
    tbody.replaceChildren(
      ...rows.map((s) =>
        h(
          "tr",
          null,
          h("td", null, fmtDate(Date.parse(s.endedAt))),
          h("td", null, findGame(s.gameId)?.name ?? s.gameId, " ", tags(s)),
          h("td", { class: "num" }, String(s.score)),
          h("td", null, metricLine(s)),
          h("td", { class: "num" }, fmtMinutes(s.seconds)),
        ),
      ),
    );
    count.textContent = rows.length ? `已显示 ${rows.length} 条` : "";
    more.hidden = !next;
  };

  const loadMore = async (reset: boolean) => {
    if (busy) return;
    if (reset) {
      rows = [];
      next = null;
    }
    busy = true;
    more.disabled = true;
    status.classList.remove("bad");
    try {
      const page = await request(() =>
        client.api.sessions.$get({ query: { ...(filters.game ? { game: filters.game } : {}), kind: filters.kind, ...(next ? { cursor: next } : {}) } }),
      );
      if (stale()) return;
      rows.push(...page.sessions);
      next = page.next;
      status.textContent = "";
    } catch (err) {
      if (stale()) return;
      status.classList.add("bad");
      status.textContent = err instanceof Error ? err.message : "加载失败";
    }
    busy = false;
    more.disabled = false;
    renderRows();
  };

  more.addEventListener("click", () => void loadMore(false));

  const gameSelect = h(
    "select",
    { class: "input select", "aria-label": "按游戏筛选", onchange: () => {
      filters.game = gameSelect.value;
      void loadMore(true);
    } },
    h("option", { value: "" }, "全部游戏"),
    ...GAMES.map((g) => h("option", { value: g.id }, g.name)),
  );
  const kindChips: HTMLElement[] = [];
  const chipRow = h(
    "div",
    { class: "chips" },
    ...(
      [
        ["all", "全部"],
        ["plan", "计划内"],
        ["free", "自由练习"],
      ] as const
    ).map(([id, label]) => {
      const chip = h("button", { class: "chip", type: "button", onclick: () => {
        filters.kind = id;
        for (const c of kindChips) c.classList.toggle("active", c === chip);
        void loadMore(true);
      } }, label);
      if (id === "all") chip.classList.add("active");
      kindChips.push(chip);
      return chip;
    }),
  );

  const list = h(
    "section",
    { class: "panel" },
    h("div", { class: "list-head" }, h("h2", null, "记录", count), h("div", { class: "filters" }, chipRow, gameSelect)),
    // 表格外面包一层：窄屏时表格自己横向滚动，不把页面撑宽
    h(
      "div",
      { class: "table-wrap" },
      h(
        "table",
        { class: "history" },
        h("thead", null, h("tr", null, h("th", null, "时间"), h("th", null, "游戏"), h("th", null, "得分"), h("th", null, "成绩"), h("th", null, "用时"))),
        tbody,
      ),
    ),
    status,
    h("div", { class: "reset-row" }, more),
  );

  // ---- 走势：三张图，数据到了再画 ----
  const hold = trendCard("集合保持", "外隐斜最该关注的一条线：能保持 5 秒以上的集合量。", "还没练过集合保持。");
  const range = trendCard("清晰单视范围", "「拉近推远」里测到的模糊点，散开和集合两个方向。", "还没做过「拉近推远」的测量。");
  const stereo = trendCard("立体视锐", "三个立体视游戏的结果，越小越精细。", "还没练过立体视。");

  const loadCharts = async () => {
    const one = (game: string, metric: string) => request(() => client.api.sessions.series.$get({ query: { game, metric } }));
    const [holdP, manualP, bo, bi, balls, hidden, ring] = await Promise.all([
      one("hold-converge", "peak"),
      one("manual-converge", "peak"),
      one("vergence-range", "bo"),
      one("vergence-range", "bi"),
      one("near-balls", "threshold"),
      one("hidden-e", "threshold"),
      one("ring-depth", "threshold"),
    ]);
    if (stale()) return;
    hold.fill((w) =>
      trend(w, [
        { label: "集合保持", color: BLUE, points: toPoints(holdP) },
        { label: "手动集合", color: GRAY, points: toPoints(manualP) },
      ]),
    );
    range.fill((w) =>
      trend(w, [
        { label: "集合", color: BLUE, points: toPoints(bo, true) },
        { label: "散开", color: GRAY, points: toPoints(bi, true) },
      ]),
    );
    stereo.fill((w) => trend(w, [{ label: "立体视", color: BLUE, points: toPoints([...balls, ...hidden, ...ring].sort((a, b) => a.at - b.at), true) }], true));
  };

  const empty = (all?.count ?? 0) === 0;
  root.append(
    header("records"),
    h(
      "div",
      { class: "page narrow" },
      h("h1", { class: "page-title" }, "训练记录"),
      h("p", { class: "page-lede" }, "只和自己比。数值受屏幕、距离和当天状态影响，趋势比单次数值更有参考价值。"),
      tiles,
      empty
        ? h("div", { class: "panel empty-panel" }, h("h2", null, "还没有记录"), h("p", null, "完成任意一个游戏后，成绩和趋势会出现在这里。"), h("a", { class: "btn primary", href: "#/" }, "去大厅挑一个开始"))
        : h("div", { class: "stack" }, dayStrip(all), h("div", { class: "trends" }, hold.section, range.section, stereo.section), list),
      footer(),
    ),
  );
  document.title = "训练记录 · 眼睛练习";

  if (empty) return;
  void loadCharts().catch(() => {
    if (stale()) return;
    for (const card of [hold, range, stereo]) card.fill(() => null);
  });
  void loadMore(true);
}

import { fmtDate, fmtMinutes } from "../core/format";
import { dayKey, loadSessions, minutesOn, streak, type Session } from "../core/storage";
import { findGame } from "../games/registry";
import { h } from "./dom";
import { footer, header } from "./layout";

const CYAN = "#3fd8ee";
const RED = "#ff5a50";
const WHITE = "#e9ebed";

interface Series {
  label: string;
  color: string;
  points: Array<[at: number, value: number]>;
}

/** 简单的趋势折线图：横轴时间，纵轴数值 */
function trend(series: Series[], lowerIsBetter = false): HTMLCanvasElement | null {
  const points = series.flatMap((s) => s.points);
  if (points.length === 0) return null;
  // 画布按实际显示的大致尺寸来画（显示时宽度 100%），文字才不会被缩小
  const w = 400;
  const hgt = 185;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = h("canvas", { class: "trend-canvas", width: Math.round(w * dpr), height: Math.round(hgt * dpr) });
  // 显示尺寸交给 CSS（宽度 100%），否则会把网格的一列撑宽
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  const pad = { l: 34, r: 84, t: 14, b: 26 };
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

  ctx.strokeStyle = "#242930";
  ctx.fillStyle = "#8d949c";
  ctx.font = '400 11px Bahnschrift, "Microsoft YaHei", sans-serif';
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
  ctx.fillText(fmtDate(t0).slice(0, 5), pad.l, hgt - 18);
  ctx.textAlign = "right";
  ctx.fillText(fmtDate(t1).slice(0, 5), w - pad.r, hgt - 18);

  for (const s of series) {
    if (!s.points.length) continue;
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    if (s.points.length > 1) {
      ctx.beginPath();
      s.points.forEach(([t, v], i) => (i === 0 ? ctx.moveTo(X(t), Y(v)) : ctx.lineTo(X(t), Y(v))));
      ctx.stroke();
    }
    for (const [t, v] of s.points) {
      ctx.beginPath();
      ctx.arc(X(t), Y(v), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const [lt, lv] = s.points[s.points.length - 1];
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = '600 12px Bahnschrift, "Microsoft YaHei", sans-serif';
    ctx.fillText(`${s.label} ${v1 < 10 ? lv.toFixed(1) : Math.round(lv)}`, X(lt) + 7, Y(lv));
  }
  return canvas;
}

function trendCard(title: string, note: string, chart: HTMLCanvasElement | null, empty: string): HTMLElement {
  return h(
    "section",
    { class: "panel trend" },
    h("h2", null, title),
    h("p", { class: "panel-note" }, note),
    chart ?? h("p", { class: "empty-line" }, empty),
  );
}

function metricLine(session: Session): string {
  const def = findGame(session.gameId);
  if (!def?.result) return "";
  return def
    .result(session.metrics)
    .map((r) => `${r.label} ${r.value}`)
    .join(" · ");
}

export function renderRecords(root: HTMLElement): void {
  const sessions = loadSessions()
    .slice()
    .sort((a, b) => a.at - b.at);
  const totalMin = sessions.reduce((sum, s) => sum + s.seconds, 0) / 60;
  const weekAgo = Date.now() - 7 * 86400000;
  const weekMin = sessions.filter((s) => s.at >= weekAgo).reduce((sum, s) => sum + s.seconds, 0) / 60;
  const pick = (ids: string[], key: string): Array<[number, number]> =>
    sessions.filter((s) => ids.includes(s.gameId) && typeof s.metrics[key] === "number").map((s) => [s.at, s.metrics[key]]);

  const tile = (label: string, value: string, unit = "") =>
    h("div", { class: "tile" }, h("span", { class: "eyebrow" }, label), h("div", { class: "tile-value" }, value, unit ? h("small", null, unit) : null));

  root.append(
    h(
      "div",
      { class: "page narrow" },
      header("records"),
      h("h1", { class: "page-title" }, "训练记录"),
      h("p", { class: "page-lede" }, "只和自己比。数值受屏幕、距离和当天状态影响，趋势比单次数值更有参考价值。"),
      h(
        "div",
        { class: "tiles" },
        tile("总次数", String(sessions.length), "次"),
        tile("累计", String(Math.round(totalMin)), "分钟"),
        tile("连续", String(streak(sessions)), "天"),
        tile("今天", String(Math.floor(minutesOn(sessions, dayKey()))), "分钟"),
        h("div", { class: "tile wide" }, h("span", { class: "eyebrow" }, "近 7 天"), h("div", { class: "tile-value" }, `${Math.round(weekMin)}`, h("small", null, "分钟"))),
      ),
      sessions.length === 0
        ? h("div", { class: "panel empty-panel" }, h("h2", null, "还没有记录"), h("p", null, "完成任意一个游戏后，成绩和趋势会出现在这里。"), h("a", { class: "btn primary", href: "#/" }, "去大厅挑一个开始"))
        : h(
            "div",
            { class: "trends" },
            trendCard(
              "集合保持",
              "外隐斜最该关注的一条线：能保持 5 秒以上的集合量。",
              trend([
                { label: "集合保持", color: CYAN, points: pick(["hold-converge"], "peak") },
                { label: "手动集合", color: WHITE, points: pick(["manual-converge"], "peak") },
              ]),
              "还没练过集合保持。",
            ),
            trendCard(
              "清晰单视范围",
              "「拉近推远」里测到的模糊点，散开和集合两个方向。",
              trend([
                { label: "集合", color: CYAN, points: pick(["vergence-range"], "bo").filter((p) => p[1] > 0) },
                { label: "散开", color: RED, points: pick(["vergence-range"], "bi").filter((p) => p[1] > 0) },
              ]),
              "还没做过「拉近推远」的测量。",
            ),
            trendCard(
              "立体视锐",
              "三个立体视游戏的结果，越小越精细。",
              trend([{ label: "立体视", color: WHITE, points: pick(["near-balls", "hidden-e", "ring-depth"], "threshold").filter((p) => p[1] > 0) }], true),
              "还没练过立体视。",
            ),
          ),
      sessions.length > 0
        ? h(
            "section",
            { class: "panel" },
            h("h2", null, "最近", h("small", null, `最近 ${Math.min(30, sessions.length)} 次`)),
            h(
              "table",
              { class: "history" },
              h("thead", null, h("tr", null, h("th", null, "时间"), h("th", null, "游戏"), h("th", null, "得分"), h("th", null, "成绩"), h("th", null, "用时"))),
              h(
                "tbody",
                null,
                ...sessions
                  .slice(-30)
                  .reverse()
                  .map((s) =>
                    h(
                      "tr",
                      null,
                      h("td", null, fmtDate(s.at)),
                      h("td", null, findGame(s.gameId)?.name ?? s.gameId),
                      h("td", { class: "num" }, String(s.score)),
                      h("td", null, metricLine(s)),
                      h("td", { class: "num" }, fmtMinutes(s.seconds)),
                    ),
                  ),
              ),
            ),
          )
        : null,
      footer(),
    ),
  );
  document.title = "训练记录 · 眼睛练习";
}

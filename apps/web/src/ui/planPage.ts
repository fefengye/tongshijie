import { DEFAULT_PLAN, type CurrentPlan, type PlanInput, type PlanView } from "@eye/shared";
import { monthOf } from "../core/dates";
import { flash, takeFlash } from "../core/flash";
import { createPlan, currentPlan, endPlan, fetchHistory, pausePlan, resumePlan, updatePlan } from "../core/plans";
import { navigate } from "../core/router";
import { localDateOf } from "../core/storage";
import { GAME_NAMES, findGame } from "../games/registry";
import { h } from "./dom";
import { footer, header } from "./layout";
import { act, note } from "./parts";
import { calendarPanel, planForm, todayCall } from "./planBits";

const STATUS_TEXT = { active: "进行中", paused: "已暂停", ended: "已结束" } as const;
const WEEKDAY_NAMES = ["日", "一", "二", "三", "四", "五", "六"];
const dateText = (d: string) => `${Number(d.slice(5, 7))} 月 ${Number(d.slice(8, 10))} 日`;
const weekdayText = (days: number[]) => [...days].sort((a, b) => a - b).map((w) => `周${WEEKDAY_NAMES[w]}`).join("、");
const toInput = (p: PlanView): PlanInput => ({ name: p.name, steps: p.steps, perDay: p.perDay, weekdays: p.weekdays, totalTarget: p.totalTarget });

/** 做一个会改变计划的动作：结束后重新画这一页，可以带一句提示 */
async function refresh(run: () => Promise<void>, message: string): Promise<void> {
  await run();
  flash(message);
  navigate("#/plan");
}

/** 进行中的计划：概况、今天的安排、调整、日历 */
function activePlan(cur: CurrentPlan): HTMLElement[] {
  const { plan } = cur;
  const call = todayCall(cur);
  const status = note();

  const pauseBtn = h(
    "button",
    {
      class: "btn",
      type: "button",
      onclick: () => void act(pauseBtn, status, {}, () => refresh(() => (plan.status === "paused" ? resumePlan(plan.id) : pausePlan(plan.id)), plan.status === "paused" ? "计划已恢复" : "计划已暂停")),
    },
    plan.status === "paused" ? "恢复计划" : "暂停",
  );
  const endBtn = h(
    "button",
    {
      class: "btn danger",
      type: "button",
      onclick: () => {
        if (!window.confirm("结束后这个计划的日历不再往后记，之后可以开一个新的。确定结束吗？")) return;
        void act(endBtn, status, {}, () => refresh(() => endPlan(plan.id), "计划已结束"));
      },
    },
    "结束计划",
  );

  const percent = plan.totalTarget ? Math.min(100, Math.round((plan.roundsDone / plan.totalTarget) * 100)) : 0;
  const summary = h(
    "section",
    { class: "panel plan-summary" },
    h(
      "div",
      { class: "plan-summary-top" },
      h(
        "div",
        null,
        h("p", { class: "eyebrow" }, `第 ${plan.seq} 阶段 · ${STATUS_TEXT[plan.status]}`),
        h("h2", null, plan.name),
        h("p", { class: "field-hint" }, `${dateText(plan.startsOn)}开始 · 每天 ${plan.perDay} 遍 · ${weekdayText(plan.weekdays)}。`),
      ),
      h("div", { class: "plan-actions" }, pauseBtn, endBtn),
    ),
    plan.totalTarget
      ? h(
          "div",
          { class: "progress-wrap" },
          h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": plan.totalTarget, "aria-valuenow": plan.roundsDone }, h("i", { style: { width: `${percent}%` } })),
          h("p", { class: "progress-text" }, h("b", null, String(plan.roundsDone)), ` / ${plan.totalTarget} 遍`),
        )
      : h("p", { class: "progress-text" }, `已累计完成 ${plan.roundsDone} 遍`),
    h("div", { class: "today-line" }, h("p", null, call.note), call.href ? h("a", { class: "btn primary", href: call.href }, call.label) : null),
    status.el,
  );

  const editor = h(
    "details",
    { class: "details" },
    h("summary", null, "调整计划"),
    h("p", { class: "field-hint" }, "步骤、每天几遍、练习日改了只从今天起生效，过去的日子按当时的安排显示。"),
    planForm({
      initial: toInput(plan),
      submitLabel: "保存修改",
      onSubmit: async (input) => {
        await updatePlan(plan.id, input);
        // 重画这一页，概况、今天的安排和日历才是新的
        flash("已保存，改动从今天起生效");
        navigate("#/plan");
      },
    }),
  );

  const calendar = calendarPanel(plan.id);
  void calendar.load();

  const historyHost = h("div");
  void renderHistory(historyHost);

  return [
    summary,
    h("div", { class: "plan-grid" }, h("section", { class: "panel" }, h("h2", null, "安排"), h("ol", { class: "plan-steps" }, ...plan.steps.map((s, i) => stepLine(s, i))), editor), h("section", { class: "panel" }, calendar.el)),
    h("section", { class: "settings-section" }, h("header", { class: "settings-head" }, h("h2", null, "历史计划")), historyHost),
  ];
}

function stepLine(step: PlanInput["steps"][number], i: number): HTMLElement {
  const game = findGame(step.gameId);
  return h(
    "li",
    null,
    h("i", null, String(i + 1)),
    h("span", { class: "plan-name" }, game?.name ?? step.gameId),
    step.load ? h("span", { class: "tag plan" }, `集合负荷 +${step.load}Δ`) : null,
    game ? h("span", { class: "plan-min" }, `约 ${Math.ceil(game.seconds / 60)} 分钟`) : null,
  );
}

/** 没有进行中的计划：先看一眼上一个，再开新的 */
async function noActivePlan(host: HTMLElement, stale: () => boolean, notice: Node[]): Promise<void> {
  let history: PlanView[] = [];
  try {
    history = await fetchHistory();
  } catch {
    // 取不到历史不影响开新计划
  }
  if (stale()) return;

  const last = history[0];
  const lastBlock = last
    ? h(
        "section",
        { class: "panel plan-summary" },
        h("p", { class: "eyebrow" }, `上一个计划 · 第 ${last.seq} 阶段 · ${last.endReason === "target" ? "达成总目标" : "已结束"}`),
        h("h2", null, last.name),
        h("p", { class: "field-hint" }, `${dateText(last.startsOn)} 至 ${last.endsOn ? dateText(last.endsOn) : "—"} · 共完成 ${last.roundsDone} 遍`),
        calendarHost(last),
      )
    : null;

  const initial: PlanInput = last ? toInput(last) : DEFAULT_PLAN;
  const historyHost = h("div");
  const blocks: Node[] = [...notice];
  if (lastBlock) blocks.push(lastBlock);
  blocks.push(
    h(
      "section",
      { class: "panel" },
      h("h2", null, last ? "开始新的计划" : "制定训练计划"),
      h("p", { class: "field-hint" }, last ? "下面已经填好上一个计划的内容，改一改就能开始。" : "排一份每天练什么。以后随时可以改，改了只影响之后。"),
      planForm({
        initial,
        submitLabel: last ? "开始新的计划" : "开始计划",
        onSubmit: async (input) => {
          await createPlan(input);
          flash("计划已开始");
          navigate("#/plan");
        },
      }),
    ),
    historyHost,
  );
  host.replaceChildren(...blocks);
  void renderHistory(historyHost);
}

/** 某个计划的日历，展开时才去取数据 */
function calendarHost(plan: PlanView): HTMLElement {
  const holder = h("div");
  const details = h("details", { class: "details" }, h("summary", null, "看它的日历"), holder);
  details.addEventListener("toggle", () => {
    if (!details.open || holder.childElementCount) return;
    const calendar = calendarPanel(plan.id, monthOf(plan.endsOn ?? localDateOf()));
    holder.replaceChildren(calendar.el);
    void calendar.load();
  });
  return details;
}

/** 已经结束的计划，新的在前 */
async function renderHistory(host: HTMLElement): Promise<void> {
  try {
    const history = await fetchHistory();
    if (!history.length) return;
    host.replaceChildren(
      h(
        "ul",
        { class: "history-list" },
        ...history.map((p) =>
          h(
            "li",
            { class: "panel history-item" },
            h("p", { class: "eyebrow" }, `第 ${p.seq} 阶段 · ${p.endReason === "target" ? "达成总目标" : "手动结束"}`),
            h("h3", null, p.name),
            h("p", { class: "field-hint" }, `${dateText(p.startsOn)} 至 ${p.endsOn ? dateText(p.endsOn) : "—"} · 共完成 ${p.roundsDone} 遍 · ${p.steps.map((s) => GAME_NAMES[s.gameId] ?? s.gameId).join(" → ")}`),
            calendarHost(p),
          ),
        ),
      ),
    );
  } catch {
    // 历史取不到就先不显示
  }
}

export function renderPlanPage(root: HTMLElement, stale: () => boolean): void {
  const cur = currentPlan();
  const body = h("div");
  root.append(
    h(
      "div",
      { class: "page" },
      header("plan"),
      h("h1", { class: "page-title" }, "计划"),
      h("p", { class: "page-lede" }, "自己排一份每天练什么，练了多少一目了然。改了只影响之后，过去的日子保持原样。"),
      body,
      footer(),
    ),
  );
  document.title = "计划 · 眼睛练习";
  // 暂停、恢复、结束、保存之后留下的一句话
  const notice = (): Node[] => {
    const message = takeFlash();
    return message ? [h("p", { class: "notice-banner ok" }, message)] : [];
  };
  if (cur) body.replaceChildren(...notice(), ...activePlan(cur));
  else void noActivePlan(body, stale, notice());
}

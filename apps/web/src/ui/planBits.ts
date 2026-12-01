import type { CalendarDay, CurrentPlan, DayState, PlanCalendar, PlanInput, PlanStep } from "@eye/shared";
import { planInputSchema, fieldErrors } from "@eye/shared";
import { leadingBlanks, monthOf, shiftMonth } from "../core/dates";
import { fetchCalendar } from "../core/plans";
import { localDateOf } from "../core/storage";
import { GAMES, GAME_NAMES, findGame } from "../games/registry";
import { h } from "./dom";
import { act, note, reportError } from "./parts";

/** 今天在计划上该做什么。大厅的今日卡片和计划页共用 */
export interface TodayCall {
  /** 按钮上的字 */
  label: string;
  /** 按钮去哪。null 表示今天没有可练的，只给提示 */
  href: string | null;
  /** 一句话说明今天的状态 */
  note: string;
  /** 大厅顶部大按钮该去哪 */
  startHref: string;
  startLabel: string;
}

export function todayCall(cur: CurrentPlan): TodayCall {
  const { plan, today } = cur;
  const play = (step: number) => `#/play/${plan.steps[step]?.gameId}?plan=${plan.id}&step=${step}`;
  const progress = `今天 ${today.roundsDone} / ${today.perDay} 遍`;
  if (plan.status === "paused") {
    return { label: "查看计划", href: "#/plan", note: "计划已暂停", startHref: "#/plan", startLabel: "查看计划" };
  }
  if (!today.scheduled) {
    return { label: "练一轮", href: plan.steps.length ? play(0) : null, note: "今天是休息日", startHref: "#/plan", startLabel: "查看计划" };
  }
  if (today.roundsDone >= today.perDay || today.resumeStep === null || !plan.steps[today.resumeStep]) {
    return { label: "再练一轮", href: plan.steps.length ? play(0) : null, note: `${progress}，今天的目标已完成`, startHref: plan.steps.length ? play(0) : "#/plan", startLabel: "再练一轮" };
  }
  const step = today.resumeStep;
  return {
    label: step === 0 ? "开始今日训练" : `接着练：${GAME_NAMES[plan.steps[step].gameId] ?? plan.steps[step].gameId}`,
    href: play(step),
    note: progress,
    startHref: play(step),
    startLabel: "开始今日训练",
  };
}

// ---------- 日历 ----------

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const STATE_LABEL: Record<DayState, string> = { full: "完成", partial: "部分完成", missed: "没练", rest: "休息日", upcoming: "还没到", out: "" };
const STATES: DayState[] = ["full", "partial", "missed", "rest", "upcoming"];

/** 某个计划的月日历，可以翻月。先画好格子，数据到了再填。initialMonth 是一开始显示的月份 */
export function calendarPanel(planId: string, initialMonth?: string): { el: HTMLElement; load: () => Promise<void> } {
  let month = initialMonth ?? monthOf(localDateOf());
  const today = localDateOf();
  const title = h("span", { class: "cal-title" });
  const body = h("div", { class: "cal-grid", role: "grid" });
  const status = note();

  const draw = (cal: PlanCalendar): void => {
    const byDate = new Map(cal.days.map((d: CalendarDay) => [d.date, d]));
    const cells: HTMLElement[] = [];
    for (let i = 0; i < leadingBlanks(month); i++) cells.push(h("div", { class: "cal-cell blank", "aria-hidden": "true" }));
    for (let day = 1; day <= cal.days.length; day++) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      const info = byDate.get(date);
      const state = info?.state ?? "out";
      cells.push(h("div", { class: `cal-cell s-${state}${date === today ? " today" : ""}`, role: "gridcell", title: `${date} ${STATE_LABEL[state]}`.trim() }, h("span", null, String(day))));
    }
    title.textContent = `${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月`;
    body.replaceChildren(...cells);
  };

  const load = async (): Promise<void> => {
    try {
      draw(await fetchCalendar(planId, month));
      status.el.textContent = "";
    } catch (err) {
      reportError(err, {}, status);
    }
  };
  const nav = (delta: number, label: string, aria: string) =>
    h("button", { class: "btn small", type: "button", "aria-label": aria, onclick: () => { month = shiftMonth(month, delta); void load(); } }, label);

  const el = h(
    "div",
    { class: "calendar" },
    h("div", { class: "cal-head" }, h("h3", { class: "form-title" }, "日历"), h("div", { class: "cal-nav" }, nav(-1, "‹", "上个月"), title, nav(1, "›", "下个月"))),
    h("div", { class: "cal-grid cal-weekdays", "aria-hidden": "true" }, ...WEEKDAYS.map((w) => h("div", { class: "cal-cell" }, w))),
    body,
    h(
      "div",
      { class: "cal-legend" },
      ...STATES.map((s) => h("span", { class: "cal-legend-item" }, h("i", { class: `cal-dot s-${s}` }), STATE_LABEL[s])),
    ),
    status.el,
  );
  return { el, load };
}

// ---------- 编辑表单 ----------

function select(cls: string, attrs: Record<string, unknown>, options: Array<{ value: string; label: string }>, value: string): HTMLSelectElement {
  const el = h("select", { class: cls, ...attrs }, ...options.map((o) => h("option", { value: o.value }, o.label)));
  el.value = value;
  return el;
}

const CATEGORY_LABEL: Record<string, string> = { simultaneous: "同时视", fusion: "双眼融合", stereo: "立体视" };
const GAME_OPTIONS = GAMES.map((g) => ({ value: g.id, label: g.name }));
const LOAD_OPTIONS = [{ value: "", label: "不加负荷" }, ...Array.from({ length: 16 }, (_, n) => ({ value: String(n + 1), label: `+${n + 1}Δ` }))];

export interface PlanFormOptions {
  initial: PlanInput;
  submitLabel: string;
  onSubmit: (input: PlanInput) => Promise<string | void>;
}

/** 一份计划的编辑表单：名字、步骤、每天几遍、练习日、总目标 */
export function planForm(opts: PlanFormOptions): HTMLElement {
  let steps: PlanStep[] = opts.initial.steps.map((s) => ({ ...s }));
  let perDay = opts.initial.perDay;
  const weekdays = new Set(opts.initial.weekdays);

  const status = note();
  const name = h("input", { class: "input", name: "name", value: opts.initial.name, maxlength: 30, placeholder: "比如：外隐斜日常流程", autocomplete: "off" });
  const total = h("input", { class: "input", name: "totalTarget", type: "number", min: 1, max: 1000, value: opts.initial.totalTarget ?? "", placeholder: "无期限" });
  const list = h("ol", { class: "step-list" });
  const summary = h("p", { class: "field-hint" });
  const submit = h("button", { class: "btn primary", type: "submit" }, opts.submitLabel);

  const minutes = (): number => steps.reduce((sum, s) => sum + (findGame(s.gameId)?.seconds ?? 0), 0) * perDay;

  const renderSteps = (): void => {
    const rows = steps.map((step, i) => {
      const game = findGame(step.gameId);
      const gameSel = select("input select step-game", { "aria-label": `第 ${i + 1} 步的游戏` }, GAME_OPTIONS, step.gameId);
      gameSel.addEventListener("change", () => {
        steps[i] = { gameId: gameSel.value };
        renderSteps();
      });
      // 只有带"集合负荷"选项的游戏才能预设负荷
      const canLoad = !!game?.options?.some((o) => o.key === "load");
      const loadSel = canLoad
        ? select("input select step-load", { "aria-label": `第 ${i + 1} 步的集合负荷` }, LOAD_OPTIONS, step.load ? String(step.load) : "")
        : null;
      loadSel?.addEventListener("change", () => {
        const load = Number(loadSel.value);
        steps[i] = load ? { gameId: steps[i].gameId, load } : { gameId: steps[i].gameId };
        renderSteps();
      });
      const tool = (text: string, title: string, run: () => void, disabled = false) =>
        h("button", { class: "step-tool", type: "button", title, "aria-label": title, disabled, onclick: run }, text);
      return h(
        "li",
        { class: "step-row" },
        h("span", { class: "step-no" }, String(i + 1)),
        h("span", { class: "step-game" }, gameSel, game ? h("small", null, `${CATEGORY_LABEL[game.category]} · 约 ${Math.round(game.seconds / 60)} 分钟`) : null),
        loadSel,
        h(
          "span",
          { class: "step-tools" },
          tool("↑", "上移", () => { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; renderSteps(); }, i === 0),
          tool("↓", "下移", () => { [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]]; renderSteps(); }, i === steps.length - 1),
          tool("✕", "去掉这一步", () => { steps.splice(i, 1); renderSteps(); }, steps.length === 1),
        ),
      );
    });
    list.replaceChildren(
      ...rows,
      h("li", { class: "step-add" }, h("button", { class: "btn small", type: "button", onclick: () => { steps.push({ gameId: GAMES[0].id }); renderSteps(); } }, "＋ 添加一步")),
    );
    const total = minutes();
    summary.textContent = `${steps.length} 个步骤，每天 ${perDay} 遍，约 ${Math.ceil(total / 60)} 分钟`;
  };

  const perDaySel = select("input select", { "aria-label": "每天完成几遍" }, [1, 2, 3, 4].map((n) => ({ value: String(n), label: `每天 ${n} 遍` })), String(perDay));
  perDaySel.addEventListener("change", () => {
    perDay = Number(perDaySel.value);
    renderSteps();
  });

  const chips = WEEKDAYS.map((label, i) => {
    // 周一起始：下标 0 是周一，而练习日用 0 表示周日
    const weekday = (i + 1) % 7;
    const chip = h("button", { class: "chip weekday-chip", type: "button", "aria-pressed": "false" }, label);
    const paint = () => {
      chip.classList.toggle("active", weekdays.has(weekday));
      chip.setAttribute("aria-pressed", String(weekdays.has(weekday)));
    };
    chip.addEventListener("click", () => {
      if (weekdays.has(weekday)) weekdays.delete(weekday);
      else weekdays.add(weekday);
      paint();
    });
    paint();
    return chip;
  });

  const read = (): PlanInput => ({
    name: name.value.trim(),
    steps: steps.map((s) => ({ ...s })),
    perDay,
    weekdays: [...weekdays].sort((a, b) => a - b),
    totalTarget: total.value.trim() === "" ? null : Number(total.value),
  });

  const form = h(
    "form",
    {
      class: "form plan-form",
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const input = read();
        const parsed = planInputSchema.safeParse(input);
        if (!parsed.success) {
          status.bad([...new Set(Object.values(fieldErrors(parsed.error)))].join("；"));
          return;
        }
        void act(submit, status, {}, () => opts.onSubmit(parsed.data));
      },
    },
    h("label", { class: "field" }, h("span", { class: "field-label" }, "计划名称"), name),
    h("div", { class: "field" }, h("span", { class: "field-label" }, "每天练什么"), list, summary),
    h("div", { class: "plan-row" }, h("div", { class: "field" }, h("span", { class: "field-label" }, "每天几遍"), perDaySel), h("div", { class: "field" }, h("span", { class: "field-label" }, "总目标（遍）"), total, h("p", { class: "field-hint" }, "累计完成这么多遍后计划自动结束。"))),
    h("div", { class: "field" }, h("span", { class: "field-label" }, "每周练哪几天"), h("div", { class: "chips" }, ...chips)),
    status.el,
    h("div", { class: "form-actions" }, submit),
  );
  renderSteps();
  return form;
}


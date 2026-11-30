import { type Anaglyph } from "../core/anaglyph";
import { DEFAULT_PX_PER_CM, demandToPx, pxToArcsec } from "../core/optics";
import { navigate } from "../core/router";
import {
  DEFAULT_SETTINGS,
  FILTER_LABELS,
  SETTINGS_KEY,
  geometryOf,
  loadSettings,
  saveSettings,
  type Eye,
  type FilterKind,
} from "../core/settings";
import { clearSessions } from "../core/storage";
import { circle, star, text } from "../games/draw";
import { h, inputRange } from "./dom";
import { footer, header, makeAnaglyph } from "./layout";

function segmented<T extends string>(
  options: ReadonlyArray<readonly [T, string]>,
  initial: T,
  onPick: (v: T) => void,
): HTMLElement {
  const buttons = options.map(([v, label]) =>
    h("button", { class: "seg", type: "button", role: "radio", onclick: () => onPick(v) }, label),
  );
  const set = (current: T) => {
    buttons.forEach((b, i) => {
      const on = options[i][0] === current;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
  };
  set(initial);
  return h("div", { class: "segmented", role: "radiogroup" }, ...buttons);
}

/** 眼镜自检图：两个词分别只给一只眼看 */
function drawCheck(eyes: Anaglyph): void {
  const w = eyes.width;
  const hgt = eyes.height;
  eyes.clear();
  const p = eyes.painter();
  p.add("left", 0, (ctx) => {
    text(ctx, "左眼", w * 0.27, hgt * 0.42, 40);
    circle(ctx, w * 0.27, hgt * 0.78, 15);
    ctx.lineWidth = 5;
    ctx.stroke();
  });
  p.add("right", 0, (ctx) => {
    text(ctx, "右眼", w * 0.73, hgt * 0.42, 40);
    star(ctx, w * 0.73, hgt * 0.78, 20, 8, 4);
    ctx.fill();
  });
  p.flush();
}

function section(num: string, title: string, ...body: Array<Node | null | false | undefined>): HTMLElement {
  return h(
    "section",
    { class: "settings-section" },
    h("header", { class: "settings-head" }, h("span", { class: "cat-index" }, num), h("h2", null, title)),
    ...body.filter((b): b is Node => !!b),
  );
}

function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h("div", { class: "field" }, h("label", null, h("span", { class: "field-label" }, label), control), hint ? h("p", { class: "field-hint" }, hint) : null);
}

export function renderSettings(root: HTMLElement): void {
  let s = loadSettings();
  const save = () => saveSettings(s);

  // ---- 1 眼镜 ----
  const checkHost = h("div", { class: "check" });
  const refreshCheck = () => {
    const eyes = makeAnaglyph("check-canvas", 480, 210, s);
    drawCheck(eyes);
    checkHost.replaceChildren(eyes.canvas);
  };

  const eyeSeg = segmented<Eye>(
    [
      ["left", "左眼看红色"],
      ["right", "右眼看红色"],
    ],
    s.redEye,
    (v) => {
      s = { ...s, redEye: v };
      save();
      refreshCheck();
    },
  );
  const filterSeg = segmented<FilterKind>(
    (Object.keys(FILTER_LABELS) as FilterKind[]).map((k) => [k, FILTER_LABELS[k]] as const),
    s.filter,
    (v) => {
      s = { ...s, filter: v };
      save();
      refreshCheck();
    },
  );
  const level = (eye: Eye) => {
    const out = h("output", { class: "range-out" }, `${Math.round(s.level[eye] * 100)}%`);
    const range = inputRange("range", { min: 0.35, max: 1, step: 0.05, value: s.level[eye] });
    range.addEventListener("input", () => {
      s = { ...s, level: { ...s.level, [eye]: Number(range.value) } };
      out.textContent = `${Math.round(Number(range.value) * 100)}%`;
      save();
      refreshCheck();
    });
    return h("label", { class: "level-row" }, h("span", null, `${eye === "left" ? "左" : "右"}眼画面亮度`), range, out);
  };
  refreshCheck();

  // ---- 2 距离 ----
  const distOut = h("output", { class: "range-out" }, `${Math.round(s.distanceCm)} cm`);
  const dist = inputRange("range wide", { min: 30, max: 100, step: 1, value: s.distanceCm });
  const setDistance = (v: number) => {
    s = { ...s, distanceCm: v };
    dist.value = String(v);
    distOut.textContent = `${Math.round(v)} cm`;
    save();
    refreshDerived();
  };
  dist.addEventListener("input", () => setDistance(Number(dist.value)));

  // ---- 3 屏幕尺寸 ----
  const bar = h("div", { class: "ruler-bar" }, h("i", null, "10 cm"));
  const ppcOut = h("output", { class: "range-out" });
  const derived = h("p", { class: "derived" });
  const ppc = inputRange("range wide", { min: 20, max: 120, step: 0.1, value: s.pxPerCm });
  const refreshDerived = () => {
    const g = geometryOf(s);
    bar.style.width = `${s.pxPerCm * 10}px`;
    ppcOut.textContent = `${s.pxPerCm.toFixed(1)} 像素/厘米`;
    derived.replaceChildren(
      `换算结果：1Δ = ${demandToPx(1, g).toFixed(1)} 像素，1 像素 ≈ ${Math.round(pxToArcsec(1, g))}″（按 ${Math.round(s.distanceCm)} cm 算）。`,
    );
  };
  ppc.addEventListener("input", () => {
    s = { ...s, pxPerCm: Number(ppc.value) };
    save();
    refreshDerived();
  });
  const resetPpc = h("button", { class: "btn small", type: "button", onclick: () => {
    s = { ...s, pxPerCm: DEFAULT_PX_PER_CM };
    ppc.value = String(DEFAULT_PX_PER_CM);
    save();
    refreshDerived();
  } }, "恢复估算值");
  refreshDerived();

  // ---- 完成 / 重置 ----
  const done = h("button", { class: "btn primary lg", type: "button", onclick: () => {
    s = { ...s, ready: true };
    save();
    navigate("#/");
  } }, "完成准备，回到大厅");
  const reset = h("button", { class: "btn danger", type: "button", onclick: () => {
    if (!window.confirm("会删除全部训练记录和设置，且无法恢复。确定吗？")) return;
    clearSessions();
    try {
      localStorage.removeItem(SETTINGS_KEY);
    } catch {
      // 存储不可用时本来就没有数据
    }
    s = structuredClone(DEFAULT_SETTINGS);
    save();
    navigate("#/");
  } }, "清空全部数据");

  root.append(
    h(
      "div",
      { class: "page narrow" },
      header("settings"),
      h("h1", { class: "page-title" }, "设置"),
      h("p", { class: "page-lede" }, "三项准备，做完一次就不用再动。换眼镜、换屏幕或换距离时回来改。"),
      section(
        "01",
        "眼镜",
        field("红色镜片戴在哪只眼前？", eyeSeg, "眼镜不同，红色镜片的位置也不同。拿不准就看下面的自检图。"),
        field("眼镜类型", filterSeg),
        h("div", { class: "level-grid" }, level("left"), level("right")),
        h("div", { class: "check-wrap" }, checkHost),
        h("p", { class: "field-hint check-hint" }, `自检：戴上眼镜，闭上左眼，应该只看得到「右眼」和一个星形；闭上右眼，只看得到「左眼」和一个圆环。如果正好相反，把上面第一项换过来。哪个画面明显偏暗，就把那一边的亮度调高。`),
      ),
      section(
        "02",
        "观看距离",
        field("眼睛到屏幕的距离", h("div", { class: "range-row" }, dist, distOut), "用尺子量一下，以后每次都在差不多的位置练。距离变了，同样的画面对应的棱镜度也会变。"),
      ),
      section(
        "03",
        "屏幕尺寸",
        h("p", { class: "field-hint" }, "把一把尺子横着贴在屏幕上，拖动滑块，让下面这条线的两端正好相距 10 厘米。"),
        h("div", { class: "ruler-wrap" }, bar),
        field("每厘米的像素数", h("div", { class: "range-row" }, ppc, ppcOut, resetPpc)),
        derived,
      ),
      section("04", "完成", done, h("div", { class: "reset-row" }, reset)),
      footer(),
    ),
  );
  document.title = "设置 · 眼睛练习";
}

import { type Anaglyph } from "../core/anaglyph";
import { updateGlasses } from "../core/auth";
import { DEFAULT_PX_PER_CM, demandToPx, pxToArcsec } from "../core/optics";
import { navigate } from "../core/router";
import {
  FILTER_LABELS,
  geometryOf,
  loadSettings,
  resetDeviceSettings,
  saveGlassesLocally,
  saveSettings,
  type Eye,
  type FilterKind,
} from "../core/settings";
import { circle, star, text } from "../games/draw";
import { h, inputRange } from "./dom";
import { makeAnaglyph } from "./layout";
import { field, note, segmented } from "./parts";

/** 眼镜自检图：两个词分别只给一只眼看 */
export function drawCheck(eyes: Anaglyph): void {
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

/**
 * 「眼镜校准」一节。三项都跟着账号走：
 * 改了先写进本机的镜像（游戏渲染时同步读它），再把完整的三项传给服务器。
 */
export function glassesBody(): Array<Node | null> {
  let s = loadSettings();
  const status = note();
  let timer = 0;
  // 一次一次排队传，保证后发的不会先到
  let chain: Promise<void> = Promise.resolve();

  const push = () => {
    const { redEye, filter, level } = s;
    chain = chain.then(async () => {
      try {
        await updateGlasses({ redEye, filter, level });
        status.ok("已保存到账号");
      } catch (err) {
        status.bad(`没保存到账号（${err instanceof Error ? err.message : "网络问题"}）。这台设备上已经生效，下次修改时会再试。`);
      }
    });
  };
  /** 滑块是连续拖动的，等手停下来再传 */
  const pushSoon = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(push, 400);
  };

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
      s = saveGlassesLocally({ redEye: v });
      refreshCheck();
      push();
    },
  );
  const filterSeg = segmented<FilterKind>(
    (Object.keys(FILTER_LABELS) as FilterKind[]).map((k) => [k, FILTER_LABELS[k]] as const),
    s.filter,
    (v) => {
      s = saveGlassesLocally({ filter: v });
      refreshCheck();
      push();
    },
  );
  const level = (eye: Eye) => {
    const out = h("output", { class: "range-out" }, `${Math.round(s.level[eye] * 100)}%`);
    const range = inputRange("range", { min: 0.35, max: 1, step: 0.05, value: s.level[eye] });
    range.addEventListener("input", () => {
      s = saveGlassesLocally({ level: { ...s.level, [eye]: Number(range.value) } });
      out.textContent = `${Math.round(Number(range.value) * 100)}%`;
      refreshCheck();
      pushSoon();
    });
    return h("label", { class: "level-row" }, h("span", null, `${eye === "left" ? "左" : "右"}眼画面亮度`), range, out);
  };
  refreshCheck();

  return [
    field("红色镜片戴在哪只眼前？", eyeSeg, "眼镜不同，红色镜片的位置也不同。拿不准就看下面的自检图。"),
    field("眼镜类型", filterSeg),
    h("div", { class: "level-grid" }, level("left"), level("right")),
    h("div", { class: "check-wrap" }, checkHost),
    h(
      "p",
      { class: "field-hint" },
      "自检：戴上眼镜，闭上左眼，应该只看得到「右眼」和一个星形；闭上右眼，只看得到「左眼」和一个圆环。如果正好相反，把上面第一项换过来。哪个画面明显偏暗，就把那一边的亮度调高。",
    ),
    status.el,
  ];
}

/**
 * 「本机设置」一节：观看距离、屏幕尺寸、训练时的声音和加油形象只跟这台设备有关，不跟账号走。
 */
export function deviceBody(): Array<Node | null> {
  let s = loadSettings();
  const status = note();

  // ---- 观看距离 ----
  const distOut = h("output", { class: "range-out" }, `${Math.round(s.distanceCm)} cm`);
  const dist = inputRange("range wide", { min: 30, max: 100, step: 1, value: s.distanceCm });
  dist.addEventListener("input", () => {
    s = { ...s, distanceCm: Number(dist.value) };
    distOut.textContent = `${Math.round(s.distanceCm)} cm`;
    saveSettings(s);
    refreshDerived();
  });

  // ---- 屏幕尺寸 ----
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
    saveSettings(s);
    refreshDerived();
  });
  const resetPpc = h("button", { class: "btn small", type: "button", onclick: () => {
    s = { ...s, pxPerCm: DEFAULT_PX_PER_CM };
    ppc.value = String(DEFAULT_PX_PER_CM);
    saveSettings(s);
    refreshDerived();
  } }, "恢复估算值");
  refreshDerived();

  const done = h("button", { class: "btn primary lg", type: "button", onclick: () => {
    s = { ...s, ready: true };
    saveSettings(s);
    navigate("#/");
  } }, "完成准备，回到大厅");

  const reset = h("button", { class: "btn danger", type: "button", onclick: () => {
    if (!window.confirm("会清掉这台设备上的观看距离和屏幕尺寸，并把声音和加油形象恢复成开启。账号里的训练记录和眼镜设置不受影响。确定吗？")) return;
    resetDeviceSettings();
    s = loadSettings();
    dist.value = String(s.distanceCm);
    distOut.textContent = `${Math.round(s.distanceCm)} cm`;
    ppc.value = String(s.pxPerCm);
    soundSeg.set(s.sound);
    mascotSeg.set(s.mascot);
    refreshDerived();
    status.ok("本机设置已恢复默认值");
  } }, "清空本机数据");

  // ---- 训练时的声音和加油形象 ----
  const onOff = (value: boolean, onPick: (v: boolean) => void) => segmented<boolean>([[true, "开"], [false, "关"]], value, onPick);
  const soundSeg = onOff(s.sound, (v) => {
    s = { ...s, sound: v };
    saveSettings(s);
  });
  const mascotSeg = onOff(s.mascot, (v) => {
    s = { ...s, mascot: v };
    saveSettings(s);
  });

  return [
    field("眼睛到屏幕的距离", h("div", { class: "range-row" }, dist, distOut), "用尺子量一下，以后每次都在差不多的位置练。距离变了，同样的画面对应的棱镜度也会变。"),
    h("p", { class: "field-hint" }, "把一把尺子横着贴在屏幕上，拖动滑块，让下面这条线的两端正好相距 10 厘米。"),
    h("div", { class: "ruler-wrap" }, bar),
    field("每厘米的像素数", h("div", { class: "range-row" }, ppc, ppcOut, resetPpc)),
    derived,
    field("训练时的声音", soundSeg, "答题的短音效和加油的语音。训练画面右上角的音符按钮就是这一个开关。"),
    field("加油的形象", mascotSeg, "画布左边的形象，连对、升级、结束时会给你加油。屏幕不够宽时不显示。"),
    done,
    status.el,
    h("div", { class: "reset-row" }, reset),
  ];
}

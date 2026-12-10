import { Anaglyph, eyeColor } from "../core/anaglyph";
import { me } from "../core/auth";
import { Cheer } from "../core/cheer";
import { fmtClock, fmtMinutes } from "../core/format";
import { phoriaName, phoriaOf, type PhoriaChoice } from "../core/phoria";
import { currentPlan, nextStepOf, noteStep } from "../core/plans";
import { recordSession } from "../core/recorder";
import { loadSettings, saveSettings, geometryOf, type Settings } from "../core/settings";
import { Rng } from "../core/rng";
import { h, inputRange } from "./dom";
import { CheerView } from "./cheerView";
import { PICK_EYE_HINT, eyeName } from "./eyes";
import { CATEGORY_NAMES, DIFFICULTY_NAMES, type Game, type GameDef, type GameWorld, type ResultRow } from "./types";

export interface Hud {
  score?: number;
  level?: number | string;
  info?: string;
}

export type Phase = "intro" | "playing" | "paused" | "result";

export interface ShellOptions {
  /** 处于训练流程中时的上下文：结算后可以直接进入下一项。load 是这一步预设的集合负荷 */
  plan?: { id: string; title: string; steps: string[]; index: number; load?: number } | null;
  planNames?: Record<string, string>;
  /** 离开这个游戏回到哪一页、按钮上怎么写：计划里的那一步回大厅，自由练习回训练游戏页 */
  exit: { to: string; label: string };
  /** 离开这个游戏；带上 to 则直接去下一个页面（比如流程里的下一项） */
  onExit: (to?: string) => void;
}

const GAME_KEYS = [" ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

/**
 * 一个游戏页面的外壳：画布、HUD、开始/暂停/结算浮层、输入。
 * 游戏本身只管 update / render 和自己的规则；训练时的加油形象和声音在 CheerView 里，
 * 外壳只在作答、升级、暂停、结束这些时刻告诉它该做什么。
 */
export class GameShell {
  readonly eyes: Anaglyph;
  readonly world: GameWorld;
  /** 这个人的隐斜类型。提示、结算里的说明和有没有「集合负荷」都按它走 */
  private readonly phoria: PhoriaChoice;
  private readonly def: GameDef;
  private readonly opts: ShellOptions;
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly countEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly hudScore: HTMLElement;
  private readonly hudLevel: HTMLElement;
  private readonly hudInfo: HTMLElement;
  private readonly hudTime: HTMLElement;
  private readonly hintText: HTMLElement;
  private readonly controlsEl: HTMLElement;
  private readonly holdBtn: HTMLElement | null;
  private readonly pauseBtn: HTMLElement;
  private readonly fsBtn: HTMLElement;
  private readonly observer: ResizeObserver;
  private readonly cleanup: Array<() => void> = [];
  private game: Game | null = null;
  private phase: Phase = "intro";
  private elapsed = 0;
  private countdown = 0;
  private raf = 0;
  private timer = 0;
  private last = 0;
  /** 加油的节奏：什么时候说话、说什么 */
  private readonly cheer: Cheer;
  /** 加油形象的界面：画布左边的一栏、静音按钮、放声音 */
  private readonly cheerView: CheerView;
  private scoreValue = 0;
  private held = false;
  private toastTimer = 0;

  constructor(def: GameDef, host: HTMLElement, settings: Settings, opts: ShellOptions) {
    this.def = def;
    this.opts = opts;
    const canvas = h("canvas", { class: "game-canvas" });
    this.eyes = new Anaglyph(canvas, 800, 500, {
      left: eyeColor("left", settings),
      right: eyeColor("right", settings),
    });
    this.countEl = h("div", { class: "countdown", "aria-live": "polite" });
    this.toastEl = h("div", { class: "toast", "aria-live": "polite" });
    this.overlay = h("div", { class: "overlay" });
    this.stage = h("div", { class: "stage" }, canvas, this.overlay, this.countEl, this.toastEl);

    this.hudScore = h("span", { class: "hud-score" }, "0");
    this.hudLevel = h("span", { class: "hud-level" });
    this.hudInfo = h("span", { class: "hud-info" });
    this.hudTime = h("span", { class: "hud-time" }, fmtClock(def.seconds));
    this.pauseBtn = h("button", { class: "icon-btn", type: "button", title: "暂停 (Esc)", "aria-label": "暂停" }, "Ⅱ");
    this.fsBtn = h("button", { class: "icon-btn", type: "button", title: "全屏", "aria-label": "全屏" }, "⛶");
    this.cheer = new Cheer({ countStreaks: !def.hold });
    // 静音按钮改的是本机设置里的声音开关，设置页里看到的是同一个。
    // 存之前重新读一遍本机设置：别的标签页后来改过的项不会被这里盖掉
    this.cheerView = new CheerView({
      mascot: settings.mascot,
      sound: settings.sound,
      onToggleSound: (sound) => saveSettings({ ...loadSettings(), sound }),
    });
    const header = h(
      "header",
      { class: "game-bar" },
      h("a", { class: "back", href: this.opts.exit.to, "aria-label": this.opts.exit.label }, "←"),
      h("div", { class: "game-title" }, h("b", null, def.name), h("span", null, CATEGORY_NAMES[def.category])),
      h("div", { class: "hud" }, this.hudLevel, this.hudScore, this.hudInfo, this.hudTime),
      h("div", { class: "game-actions" }, this.cheerView.soundBtn, this.pauseBtn, this.fsBtn),
    );

    this.hintText = h("span", { class: "hint-text" }, def.controls);
    this.controlsEl = h("div", { class: "hint-controls" });
    this.holdBtn = def.hold ? h("button", { class: "hold-btn", type: "button" }, "按住") : null;
    const footer = h("footer", { class: "hint-bar" }, this.hintText, this.controlsEl, this.holdBtn);

    // 顶栏和底栏通栏，中间一行是加油形象和画布
    this.root = h("div", { class: "game" }, header, h("div", { class: "game-body" }, this.cheerView.side, this.stage), footer);
    host.append(this.root);

    this.phoria = phoriaOf(me()?.user);
    this.world = {
      shell: this,
      eyes: this.eyes,
      w: 800,
      h: 500,
      rng: new Rng(),
      settings,
      geometry: geometryOf(settings),
      options: {},
      phoria: this.phoria,
      weakEye: me()?.user.nonDominantEye ?? null,
    };

    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(this.stage);

    this.listen(canvas, "pointerdown", (e) => {
      const p = e as PointerEvent;
      try {
        canvas.setPointerCapture(p.pointerId);
      } catch {
        // 指针已失效时不影响这次点击
      }
      this.dispatchPointer(p, "down");
    });
    this.listen(canvas, "pointermove", (e) => this.dispatchPointer(e as PointerEvent, "move"));
    this.listen(window, "pointerup", (e) => this.dispatchPointer(e as PointerEvent, "up"));
    this.listen(window, "keydown", (e) => this.onKeyDown(e as KeyboardEvent));
    this.listen(window, "keyup", (e) => {
      if ((e as KeyboardEvent).key === " " && this.def.hold) this.setHeld(false);
    });
    this.listen(document, "visibilitychange", () => {
      if (document.hidden && this.phase === "playing" && this.countdown <= 0) this.pause();
    });
    this.listen(this.pauseBtn, "click", () => (this.phase === "paused" ? this.resume() : this.pause()));
    this.listen(this.fsBtn, "click", () => this.toggleFullscreen());
    this.listen(document, "fullscreenchange", () => {
      const on = document.fullscreenElement === this.root;
      this.fsBtn.textContent = on ? "⤢" : "⛶";
      this.fsBtn.title = on ? "退出全屏" : "全屏";
    });
    const holdBtn = this.holdBtn;
    if (holdBtn) {
      // 按住 = "现在是单一清晰的"。触屏可以用一根手指一直按着，另一只手答题
      this.listen(holdBtn, "pointerdown", (e) => {
        const p = e as PointerEvent;
        p.preventDefault();
        // 捕获指针是为了手指移出按钮也不算松开；指针已经失效时捕获会抛错，不影响按住本身
        try {
          holdBtn.setPointerCapture(p.pointerId);
        } catch {
          // 忽略
        }
        this.setHeld(true);
      });
      const release = () => this.setHeld(false);
      this.listen(holdBtn, "pointerup", release);
      this.listen(holdBtn, "pointercancel", release);
      this.listen(holdBtn, "lostpointercapture", release);
    }

    this.showIntro();
    this.fit();
  }

  // ---------- 游戏可用的接口 ----------

  get score(): number {
    return this.scoreValue;
  }

  set score(v: number) {
    this.scoreValue = v;
    this.hudScore.textContent = String(Math.round(v));
  }

  get isHeld(): boolean {
    return this.held;
  }

  /** 当前这个游戏是提前结束还是自然到时 */
  get secondsPlayed(): number {
    return this.elapsed;
  }

  setHud(hud: Hud): void {
    if (hud.score !== undefined) this.score = hud.score;
    if (hud.level !== undefined) this.hudLevel.textContent = String(hud.level);
    if (hud.info !== undefined) this.hudInfo.textContent = hud.info;
  }

  setHint(text: string): void {
    this.hintText.textContent = text;
  }

  /** 游戏把自己的滑块、按钮放这里 */
  get controls(): HTMLElement {
    return this.controlsEl;
  }

  toast(text: string, tone: "ok" | "bad" | "info" = "info"): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.className = `toast show ${tone}`;
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove("show"), 1500);
  }

  /** 一次作答的结果。游戏在判定了对错的地方调用，加油形象据此做小动作、放音效，连对连错够了还会说一句 */
  note(ok: boolean): void {
    if (this.phase !== "playing" || this.countdown > 0) return;
    this.cheerView.perform(this.cheer.answer(ok));
  }

  /** 难度提高了一档：加油形象会说一句升级台词 */
  levelUp(): void {
    if (this.phase !== "playing" || this.countdown > 0) return;
    this.cheerView.perform(this.cheer.levelUp());
  }

  /**
   * 结束并进入结算。游戏可以提前调用（算自然结束）。
   * 用户在暂停菜单里点"结束并结算"时 early 为 true：这一场会记下"提前结束"。
   */
  finish(early = false): void {
    if (this.phase === "result") return;
    this.phase = "result";
    this.setHeld(false);
    const metrics = { ...(this.game?.metrics?.() ?? {}) };
    const seconds = Math.round(this.elapsed);
    const score = Math.round(this.scoreValue);
    // 没登录时不会有游戏页面，这里只是保险
    const m = me();
    const plan = this.opts.plan;
    const recorded = m
      ? recordSession(
          { gameId: this.def.id, seconds, score, metrics, options: { ...this.world.options }, early, plan: plan ? { id: plan.id, step: plan.index } : null },
          m.user.id,
        )
      : null;
    // 今天的进度先补上，"下一项"才知道这一遍走完没有
    if (plan) noteStep(plan.id, plan.index, early);
    this.showResult(metrics, seconds, score, recorded?.uploaded ?? null);
    // 结算画面上的庆祝要动起来，哪怕是从暂停里直接结束的
    this.syncStill();
    this.cheerView.perform(this.cheer.finish(early));
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.timer);
    this.observer.disconnect();
    this.cheerView.destroy();
    for (const fn of this.cleanup) fn();
    this.root.remove();
  }

  // ---------- 内部流程 ----------

  private listen(target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, options);
    this.cleanup.push(() => target.removeEventListener(type, fn, options));
  }

  private showOverlay(content: HTMLElement | null): void {
    this.overlay.replaceChildren(...(content ? [content] : []));
    this.overlay.classList.toggle("show", !!content);
  }

  private showIntro(): void {
    this.phase = "intro";
    const { def } = this;
    // 内隐斜不加集合负荷：滑块不出现，计划里预设过的也不算
    const options = (def.options ?? []).filter((o) => o.key !== "load" || this.phoria !== "eso");
    const tip = def.tip?.[this.phoria];
    // 关键的画面交给非主视眼的游戏：说一声交给哪只眼。资料里还没选时两只眼轮着来，提醒去选
    const weak = this.world.weakEye;
    const eyeNote = !def.weakEye ? null : weak ? `这一局关键的画面交给${eyeName(weak)}（你的非主视眼）看，让它多参与。` : `还没选非主视眼，这一局两只眼轮着来。${PICK_EYE_HINT}`;
    const plan = this.opts.plan;
    const kicker = plan
      ? `${plan.title} · 第 ${plan.index + 1} / ${plan.steps.length} 项 · ${CATEGORY_NAMES[def.category]}`
      : `${CATEGORY_NAMES[def.category]} · ${DIFFICULTY_NAMES[def.difficulty]} · 约 ${fmtMinutes(def.seconds)}`;
    // 计划里的这一步预设了集合负荷时，滑块从预设值开始
    const preset = this.opts.plan?.load;
    const sliders = options.map((o) => {
      const initial = o.key === "load" && preset !== undefined ? preset : o.def;
      const value = h("output", null, o.format?.(initial) ?? String(initial));
      const range = inputRange("range", { min: o.min, max: o.max, step: o.step, value: initial });
      const update = () => {
        this.world.options[o.key] = Number(range.value);
        value.textContent = o.format?.(Number(range.value)) ?? range.value;
      };
      range.addEventListener("input", update);
      update();
      return h("label", { class: "opt" }, h("span", null, o.label), range, value);
    });
    const card = h(
      "div",
      { class: "overlay-card" },
      h("div", { class: "kicker" }, kicker),
      h("h2", null, def.name),
      h("ul", { class: "how" }, ...def.how.map((line) => h("li", null, line))),
        tip ? h("p", { class: "tip" }, h("b", null, `${phoriaName(this.phoria)}重点 `), tip) : null,
        eyeNote ? h("p", { class: "tip" }, h("b", null, "非主视眼 "), eyeNote) : null,
      sliders.length ? h("div", { class: "opts" }, ...sliders) : null,
      h(
        "div",
        { class: "actions" },
        h("button", { class: "btn primary", type: "button", onclick: () => this.begin() }, "开始训练"),
        h("button", { class: "btn", type: "button", onclick: () => this.opts.onExit() }, this.opts.exit.label),
      ),
    );
    this.showOverlay(card);
  }

  private begin(): void {
    this.game?.onHold?.(false);
    // 先清掉上一局留下的控件，游戏在 create 里会把自己的滑块、按钮放进来
    this.controlsEl.replaceChildren();
    this.hintText.textContent = this.def.controls;
    this.game = this.def.create(this.world);
    this.elapsed = 0;
    this.score = 0;
    this.setHud({ level: "", info: "" });
    this.hudTime.textContent = fmtClock(this.def.seconds);
    this.countdown = 3;
    this.phase = "playing";
    this.showOverlay(null);
    this.game.onResize?.(this.world.w, this.world.h);
    this.game.render?.();
    // 点「开始训练」是浏览器认可的一次点击，趁现在把声音打开，之后不是由点击触发的音才放得出来
    this.cheerView.unlock();
    this.cheerView.perform(this.cheer.start());
    this.last = performance.now();
    this.arm();
  }

  private loop = (now: number): void => {
    this.arm();
    // 钳在 [0, 50ms]：标签页切回来时不会一下跳一大步，时间戳异常也不会倒着走
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    const game = this.game;
    if (this.phase !== "playing" || !game) return;
    if (this.countdown > 0) {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      this.countEl.textContent = String(n);
      this.countEl.classList.toggle("show", n > 0);
      game.render?.();
      return;
    }
    this.elapsed += dt;
    game.update?.(dt, this.elapsed);
    game.render?.();
    this.hudTime.textContent = fmtClock(this.def.seconds - this.elapsed);
    if (this.elapsed >= this.def.seconds) this.finish();
  };

  /**
   * 安排下一帧。正常情况下 requestAnimationFrame 先触发并重新安排，定时器被清掉；
   * 个别内嵌浏览器不触发 requestAnimationFrame，这时由定时器兜底（约 30 帧/秒）。
   */
  private arm(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.timer);
    this.raf = requestAnimationFrame(this.loop);
    this.timer = window.setTimeout(() => this.loop(performance.now()), 34);
  }

  private pause(): void {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.setHeld(false);
    this.countEl.classList.remove("show");
    this.cheer.pause();
    this.syncStill();
    this.cheerView.quiet();
    this.showOverlay(
      h(
        "div",
        { class: "overlay-card" },
        h("div", { class: "kicker" }, "已暂停"),
        h("h2", null, "休息一下"),
        h(
          "div",
          { class: "actions" },
          h("button", { class: "btn primary", type: "button", onclick: () => this.resume() }, "继续"),
          h("button", { class: "btn", type: "button", onclick: () => this.finish(true) }, "结束并结算"),
        ),
      ),
    );
  }

  private resume(): void {
    if (this.phase !== "paused") return;
    this.phase = "playing";
    this.cheer.resume();
    this.syncStill();
    this.showOverlay(null);
    this.last = performance.now();
  }

  private showResult(metrics: Record<string, number>, seconds: number, score: number, uploaded: Promise<boolean> | null): void {
    const rows: ResultRow[] = this.def.result?.(metrics, this.phoria) ?? [];
    const next = this.nextStep();
    // 成绩上传的结果：成功、或者暂时留在本机等联网
    const sync = h("p", { class: "sync-line" }, uploaded ? "正在保存成绩…" : "");
    uploaded?.then((ok) => {
      sync.textContent = ok ? "成绩已保存到账号" : "暂时连不上服务器，成绩已保存在本机，联网后自动上传";
      sync.classList.toggle("bad", !ok);
    });
    const card = h(
      "div",
      { class: "overlay-card result" },
      h("div", { class: "kicker" }, "训练完成"),
      h("h2", { class: "score" }, String(score), h("small", null, "分")),
      h("p", { class: "duration" }, `用时 ${fmtClock(seconds)}`),
      sync,
      rows.length
        ? h(
            "dl",
            { class: "rows" },
            ...rows.flatMap((r) => [
              h("dt", null, r.label),
              h("dd", null, r.value),
              ...(r.note ? [h("p", { class: "note" }, r.note)] : []),
            ]),
          )
        : null,
      h(
        "div",
        { class: "actions" },
        next
          ? h("button", { class: "btn primary", type: "button", onclick: () => this.opts.onExit(`#/play/${next.id}?plan=${next.plan}&step=${next.step}`) },
              next.again ? `再练一遍：${next.name} →` : `下一项：${next.name} →`)
          : h("button", { class: "btn primary", type: "button", onclick: () => this.begin() }, "再来一次"),
        h("button", { class: "btn", type: "button", onclick: () => (next ? this.begin() : this.opts.onExit()) }, next ? "再来一次" : this.opts.exit.label),
        next ? h("button", { class: "btn", type: "button", onclick: () => this.opts.onExit() }, this.opts.exit.label) : null,
      ),
    );
    this.showOverlay(card);
  }

  /** 接下来去第几项。今天不用再练时是 null */
  private nextStep(): { id: string; name: string; plan: string; step: number; again: boolean } | null {
    const p = this.opts.plan;
    if (!p) return null;
    const step = nextStepOf(currentPlan(), p.index, p.steps.length);
    if (step === null) return null;
    const id = p.steps[step];
    return { id, name: this.opts.planNames?.[id] ?? id, plan: p.id, step, again: step <= p.index };
  }

  // ---------- 加油形象和声音 ----------

  /** 把加油调度给出的动作演出来：换姿势、放音效、说台词 */
  /** 按着「按住」或者暂停的时候，形象一动不动，连呼吸都停 */
  private syncStill(): void {
    this.cheerView.setStill(this.held || this.phase === "paused");
  }

  // ---------- 输入 ----------

  private dispatchPointer(e: PointerEvent, kind: "down" | "up" | "move"): void {
    if (this.phase !== "playing" || this.countdown > 0 || !this.game?.onPointer) return;
    const r = this.eyes.canvas.getBoundingClientRect();
    this.game.onPointer(e.clientX - r.left, e.clientY - r.top, kind);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    // 焦点在滑块上时让方向键正常调节滑块
    if (target && target.tagName === "INPUT") return;
    if (this.phase === "result") return;
    if (GAME_KEYS.includes(e.key)) e.preventDefault();
    if (this.phase === "paused") {
      if (e.key === " " || e.key === "Escape") this.resume();
      return;
    }
    if (e.key === "Escape") return this.pause();
    if (this.phase !== "playing" || this.countdown > 0) return;
    if (e.key === " " && this.def.hold) return this.setHeld(true);
    this.game?.onKey?.(e.key, e.repeat);
  }

  private setHeld(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    this.holdBtn?.classList.toggle("active", held);
    this.game?.onHold?.(held);
    const action = this.cheer.hold(held);
    this.syncStill();
    // 按住 = "现在是单一清晰的"，正在对眼：正在说的台词、还在响的音效立刻停，直到松开
    if (held) this.cheerView.quiet();
    else this.cheerView.perform(action);
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.root.requestFullscreen();
    } catch {
      // 浏览器拒绝全屏时忽略
    }
  }

  // ---------- 尺寸 ----------

  private fit(): void {
    const w = Math.max(240, Math.floor(this.stage.clientWidth));
    const hgt = Math.max(240, Math.floor(this.stage.clientHeight));
    if (w === this.world.w && hgt === this.world.h) return;
    this.world.w = w;
    this.world.h = hgt;
    this.eyes.resize(w, hgt);
    this.eyes.clear();
    this.game?.onResize?.(w, hgt);
    this.game?.render?.();
  }
}

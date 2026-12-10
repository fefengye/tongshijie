import type { CheerAction, CheerLine, CheerPose } from "../core/cheer";
import { createSfx, type SfxPlayer } from "../core/sfx";
import { allVoiceUrls, createVoice, preloadVoice, voiceUrl, type VoicePlayer } from "../core/voice";
import { h } from "./dom";

/** 拼出 public/mascot/ 下图片的地址 */
const mascotSrc = (file: string): string => `${import.meta.env.BASE_URL}mascot/${file}`;

/** 加油形象每个姿势的图片文件，在 apps/web/public/mascot/ 下。竖大拇指沿用原来的吉祥物 */
const POSE_FILES: Record<CheerPose, string> = {
  idle: "mascot-idle.svg",
  thumbs: "mascot.svg",
  oops: "mascot-oops.svg",
  cheer: "mascot-cheer.svg",
  comfort: "mascot-comfort.svg",
  celebrate: "mascot-celebrate.svg",
};

/** 小动作停这么久就回到安静 */
const LIGHT_POSE_MS = 900;
/** 关着声音时，气泡里的字停这么久 */
const LINE_MS = 2600;
/** 语音迟迟不结束时，一句话最多停这么久 */
const LINE_MAX_MS = 8000;

export interface CheerViewOptions {
  /** 本机设置里的两个开关 */
  mascot: boolean;
  sound: boolean;
  /** 用户点了静音按钮。把新值存下来是调用方的事 */
  onToggleSound: (sound: boolean) => void;
}

/**
 * 加油形象的界面：画布左边的一栏（台词的气泡和形象）、顶栏上的静音按钮，以及放声音。
 * 它只管演出——按 Cheer 给出的动作换姿势、显示台词、放音效和语音；什么时候加油由外壳决定。
 */
export class CheerView {
  /** 画布左边的一栏，放在顶栏和底栏之间 */
  readonly side: HTMLElement;
  /** 顶栏上的音符按钮 */
  readonly soundBtn: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly sfx: SfxPlayer = createSfx();
  private readonly voice: VoicePlayer = createVoice();
  private readonly onToggleSound: (sound: boolean) => void;
  private sound: boolean;
  private poseTimer = 0;
  private bubbleTimer = 0;
  /** 正在说的是第几句，免得上一句的收尾把下一句的气泡收掉 */
  private lineToken = 0;

  constructor(opts: CheerViewOptions) {
    this.sound = opts.sound;
    this.onToggleSound = opts.onToggleSound;
    this.soundBtn = h("button", { class: "icon-btn sound-btn", type: "button", onclick: () => this.setSound(!this.sound) }, "♪");
    this.paintSoundBtn();

    // 六个姿势的图片叠在一起，靠 data-pose 显示其中一个；上面是台词的气泡
    this.stage = h(
      "div",
      { class: "cheer-stage", "data-pose": "idle" },
      ...(Object.keys(POSE_FILES) as CheerPose[]).map((pose) =>
        h("img", { class: `pose-${pose}`, src: mascotSrc(POSE_FILES[pose]), width: 200, height: 200, alt: "", "aria-hidden": "true" }),
      ),
    );
    this.bubble = h("p", { class: "cheer-bubble", "aria-live": "polite" });
    // 关掉了加油形象，这一栏就不占位置，画布保持原来的大小
    this.side = h("aside", { class: "game-side", hidden: !opts.mascot }, this.bubble, this.stage);
    // 进游戏时先把台词的语音取回来，第一句开口时不用等
    preloadVoice(allVoiceUrls());
  }

  /** 提前把声音打开。要趁用户点过页面的那一刻调用，之后不是由点击触发的音才放得出来 */
  unlock(): void {
    this.sfx.unlock();
  }

  /** 演出一个动作：换姿势、放音效、说台词。动作里的 null 表示这一项不变 */
  perform(action: CheerAction | null): void {
    if (!action) return;
    // 小动作停一下就回到安静；说话时等话说完再回；庆祝和安静一直保持，直到下一次动作
    if (action.pose) {
      const hold = action.line || action.pose === "celebrate" || action.pose === "idle" ? 0 : LIGHT_POSE_MS;
      this.setPose(action.pose, hold);
    }
    if (action.sfx && this.sound) this.sfx.play(action.sfx);
    if (action.line) this.say(action.line);
  }

  /**
   * 立刻安静下来：停下语音和音效，收起气泡，回到安静的姿势。
   * 暂停和按住「按住」的时候用——那时正在对眼，旁边不该有任何动静
   */
  quiet(): void {
    this.voice.stop();
    this.sfx.stop();
    window.clearTimeout(this.poseTimer);
    window.clearTimeout(this.bubbleTimer);
    this.bubble.classList.remove("show");
    this.setPose("idle", 0);
  }

  /** 一动不动（连呼吸都停）：按着「按住」或者暂停的时候 */
  setStill(still: boolean): void {
    if (still) this.stage.dataset.still = "";
    else delete this.stage.dataset.still;
  }

  /** 换开关。训练画面上的静音按钮和本机设置里的「训练时的声音」是同一个，新值由调用方存起来 */
  setSound(on: boolean): void {
    this.sound = on;
    this.paintSoundBtn();
    this.onToggleSound(on);
    if (on) this.sfx.unlock();
    else this.quiet();
  }

  destroy(): void {
    window.clearTimeout(this.poseTimer);
    window.clearTimeout(this.bubbleTimer);
    this.voice.stop();
    this.sfx.stop();
  }

  /** holdMs 大于 0 时，过了这么久回到安静；为 0 就一直保持，直到下一次动作 */
  private setPose(pose: CheerPose, holdMs: number): void {
    window.clearTimeout(this.poseTimer);
    // 同一个姿势连着出现时，先摘掉再加回去，动画才会重新播一遍
    if (this.stage.dataset.pose === pose) delete this.stage.dataset.pose;
    void this.stage.offsetWidth;
    this.stage.dataset.pose = pose;
    if (holdMs > 0) this.poseTimer = window.setTimeout(() => this.setPose("idle", 0), holdMs);
  }

  /** 说一句台词：气泡里显示同一句话，开着声音时同时放语音；说完回到安静 */
  private say(line: CheerLine): void {
    const token = ++this.lineToken;
    this.bubble.textContent = line.text;
    this.bubble.classList.add("show");
    const settle = () => {
      if (token !== this.lineToken) return;
      window.clearTimeout(this.bubbleTimer);
      this.bubble.classList.remove("show");
      // 庆祝的姿势留到离开，不因为话说完了就变回安静
      if (this.stage.dataset.pose !== "celebrate") this.setPose("idle", 0);
    };
    if (!this.sound) {
      this.bubbleTimer = window.setTimeout(settle, LINE_MS);
      return;
    }
    // 语音迟迟不结束（比如文件没取到）时不能一直停在这个姿势上
    this.bubbleTimer = window.setTimeout(settle, LINE_MAX_MS);
    void this.voice.speak(voiceUrl(line)).then(settle);
  }

  private paintSoundBtn(): void {
    const label = this.sound ? "静音" : "开启声音";
    this.soundBtn.classList.toggle("off", !this.sound);
    this.soundBtn.title = label;
    this.soundBtn.setAttribute("aria-label", label);
  }
}

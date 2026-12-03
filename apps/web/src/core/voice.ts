import { LINES, type CheerLine, type LineKind } from "./cheer";

/** 语音文件夹的名字（apps/web/public/voice/ 下）。换音色就换这个名字，做法见 docs/voice.md */
const VOICE = "xiaoyi";

/** 一句台词对应的语音文件。文件名是「类别-序号」，序号从 1 起 */
export function voiceUrl(line: Pick<CheerLine, "kind" | "index">): string {
  return `${import.meta.env.BASE_URL}voice/${VOICE}/${line.kind}-${line.index + 1}.mp3`;
}

/** 所有台词的语音文件 */
export function allVoiceUrls(): string[] {
  return (Object.keys(LINES) as LineKind[]).flatMap((kind) => LINES[kind].map((_, index) => voiceUrl({ kind, index })));
}

export interface VoicePlayer {
  /** 放一句台词，上一句还没放完时先停掉。放完或被停掉时结束 */
  speak(src: string): Promise<void>;
  stop(): void;
}

/** 用一个 audio 元件轮流放台词 */
export function createVoice(): VoicePlayer {
  const el = new Audio();
  el.preload = "auto";
  return {
    speak(src) {
      el.pause();
      el.currentTime = 0;
      el.src = src;
      return new Promise((resolve) => {
        el.onended = () => resolve();
        el.onerror = () => resolve();
        // 还没点过页面、或者没有声音设备时放不出来：当作已经放完，气泡照常显示一会儿
        el.play().catch(() => resolve());
      });
    },
    stop() {
      el.pause();
    },
  };
}

/** 提前把所有台词的语音取回来，第一句开口时不用等下载 */
export function preloadVoice(srcs: readonly string[]): void {
  for (const src of srcs) {
    const el = new Audio();
    el.preload = "auto";
    el.src = src;
  }
}

import type { Sfx } from "./cheer";

/** 一个音：频率（Hz）、开始时间（秒）、时长（秒）、音量 */
type Note = readonly [freq: number, at: number, dur: number, gain: number];

/**
 * 每种短音效的音符。都是柔和的小音：
 * 答对是两个上行的音，答错是一个低而轻的音，升级是三个上行的音，结算是轻轻一声铃。
 */
const NOTES: Record<Sfx, { wave: OscillatorType; notes: readonly Note[] }> = {
  correct: { wave: "triangle", notes: [[1046.5, 0, 0.16, 0.22], [1318.5, 0.09, 0.28, 0.2]] },
  wrong: { wave: "sine", notes: [[196, 0, 0.26, 0.2]] },
  level: { wave: "triangle", notes: [[523.25, 0, 0.22, 0.2], [659.25, 0.1, 0.22, 0.2], [783.99, 0.2, 0.3, 0.2]] },
  done: { wave: "sine", notes: [[523.25, 0, 0.7, 0.18], [783.99, 0.06, 0.8, 0.14]] },
};

export interface SfxPlayer {
  /** 提前把声音打开。要在用户点过页面的那一刻调用，之后不是由点击触发的音才放得出来 */
  unlock(): void;
  /** 放一个音效。一次只响一个：上一个还没衰减完的音先收掉，两个音不叠在一起 */
  play(kind: Sfx): void;
  /** 停掉还在响的音 */
  stop(): void;
}

/** 现场合成的短音效，不用音频文件。浏览器不支持时什么都不做 */
export function createSfx(): SfxPlayer {
  let ctx: AudioContext | null = null;
  /** 还在响的音的音量控制 */
  const ringing = new Set<GainNode>();

  const open = (): AudioContext | null => {
    try {
      ctx ??= new AudioContext();
    } catch {
      // 浏览器不支持 Web Audio
      return null;
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  };

  /** 还在响的音在 30 毫秒内收掉。一下停掉会有一声爆音 */
  const hush = (ac: AudioContext): void => {
    const t = ac.currentTime;
    for (const amp of ringing) {
      // 只收音量，不提前停振荡器：它的结束时间是排好的，到点自己会停
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(Math.max(amp.gain.value, 0.0001), t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    }
    ringing.clear();
  };

  return {
    unlock: open,
    play(kind) {
      const ac = open();
      if (!ac) return;
      hush(ac);
      const { wave, notes } = NOTES[kind];
      for (const [freq, at, dur, gain] of notes) {
        const osc = ac.createOscillator();
        const amp = ac.createGain();
        const t = ac.currentTime + at;
        osc.type = wave;
        osc.frequency.value = freq;
        // 15 毫秒内起来，再按指数衰减到听不见，两头都没有爆音
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(gain, t + 0.015);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(amp);
        amp.connect(ac.destination);
        osc.start(t);
        osc.stop(t + dur + 0.05);
        ringing.add(amp);
        osc.onended = () => ringing.delete(amp);
      }
    },
    stop() {
      if (ctx) hush(ctx);
    },
  };
}

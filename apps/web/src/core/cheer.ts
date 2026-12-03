export type CheerPose = "idle" | "thumbs" | "oops" | "cheer" | "comfort" | "celebrate";
export type Sfx = "correct" | "wrong" | "level" | "done";
export type LineKind = "open" | "streak" | "level" | "comfort" | "done" | "early";

/** 要说的一句台词：类别、在台词表里的序号、原句 */
export interface CheerLine {
  kind: LineKind;
  index: number;
  text: string;
}

/** 一次加油动作：要摆的姿势、要说的台词、要放的音效。null 表示这一项不变 */
export interface CheerAction {
  pose: CheerPose | null;
  line: CheerLine | null;
  sfx: Sfx | null;
}

export interface CheerOptions {
  /**
   * 数不数连对、连错。一题一题作答的游戏才数，数够了会说一句台词；
   * 带「按住」的游戏不数，作答只换一个小姿势
   */
  countStreaks: boolean;
  /** 换掉其中几类台词（测试用）；没给的用内置的 */
  lines?: Partial<Record<LineKind, readonly string[]>>;
  random?: () => number;
  /**
   * 现在是第几秒。按真实时间算，不按这一场练了多久，这样点了「再来一次」以后
   * 两句台词之间隔了多久还算得清。测试里换成假的时钟
   */
  now?: () => number;
}

/**
 * 内置的台词。每句不超过 12 个字，全部普通话，不称呼名字。
 * 对应的语音文件在 apps/web/public/voice/ 下，文件名是「类别-序号」，序号从 1 起。
 */
export const LINES: Record<LineKind, readonly string[]> = {
  open: ["准备好了吗？我们一起加油！", "深呼吸，我们开始啦！", "眼镜戴正，我们开始吧！", "今天也一起加油吧！"],
  streak: ["连对五次，真稳！", "两只眼睛配合得真好！", "状态不错，继续保持！", "越来越顺了，真棒！"],
  level: ["升级啦，难度提高一点！", "更难一档，你也接得住！", "进阶了，眼睛越来越默契！"],
  comfort: ["没关系，慢慢来。", "做错很正常，再来一次。", "累了就闭一会儿眼，再继续。", "看不清楚就放松一下，别硬撑。"],
  done: ["练完啦，去望望远处吧！", "坚持下来，就很了不起！", "这一场结束了，做得很好！"],
  early: ["先练到这里，休息一下吧。", "留一点力气，下次再练。", "今天先到这里，眼睛歇一歇。"],
};

/** 加油的节奏，都是可以调的数字 */
export const CHEER_RULES = {
  /** 连续答对多少次说一句连对台词 */
  streak: 5,
  /** 连续答错多少次说一句安慰台词 */
  errors: 3,
  /** 两句台词之间至少隔多少秒 */
  minGap: 15,
};

export class Cheer {
  private readonly countStreaks: boolean;
  private readonly lines: Record<LineKind, readonly string[]>;
  private readonly random: () => number;
  private readonly now: () => number;
  /** 每一类台词上一次抽到的是第几句 */
  private readonly lastPick = new Map<LineKind, number>();
  private streak = 0;
  private errors = 0;
  /** 上一句台词说的是什么时候。新开一场也不清零：接着上一场的结束语算间隔。从没说过话时是负无穷 */
  private lastLineAt = Number.NEGATIVE_INFINITY;
  /** 此刻是否正按着「按住」。暂停中也照样记，继续之后才对得上 */
  private held = false;
  private paused = false;
  private ended = false;

  constructor(opts: CheerOptions) {
    this.countStreaks = opts.countStreaks;
    this.lines = { ...LINES, ...opts.lines };
    this.random = opts.random ?? Math.random;
    this.now = opts.now ?? (() => Date.now() / 1000);
  }

  /**
   * 一场开始：摆加油的姿势，说一句开场台词。
   * 离上一句台词还不到 minGap 秒（刚点了「再来一次」，上一场的结束语还在耳边）就只摆姿势
   */
  start(): CheerAction {
    this.streak = 0;
    this.errors = 0;
    this.held = false;
    this.paused = false;
    this.ended = false;
    return { pose: "cheer", line: this.say("open"), sfx: null };
  }

  /** 暂停中、已经结束、或者正按着：这时不动也不出声 */
  private quiet(): boolean {
    return this.held || this.paused || this.ended;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  /** 从一类台词里抽一句。抽到和上一次相同的就换下一句，不连着重复 */
  private line(kind: LineKind): CheerLine | null {
    const pool = this.lines[kind];
    if (!pool?.length) return null;
    let index = Math.min(pool.length - 1, Math.floor(this.random() * pool.length));
    if (pool.length > 1 && index === this.lastPick.get(kind)) index = (index + 1) % pool.length;
    this.lastPick.set(kind, index);
    return { kind, index, text: pool[index] };
  }

  /** 说一句台词。离上一句不到 minGap 秒就先不说 */
  private say(kind: LineKind): CheerLine | null {
    const now = this.now();
    if (now - this.lastLineAt < CHEER_RULES.minGap) return null;
    const line = this.line(kind);
    if (line) this.lastLineAt = now;
    return line;
  }

  /** 按住或松开。按住的那一刻回到安静。暂停中不演出，但照样记下 */
  hold(held: boolean): CheerAction | null {
    this.held = held;
    if (this.paused || this.ended) return null;
    return held ? { pose: "idle", line: null, sfx: null } : null;
  }

  /** 难度提高了一档：摆加油的姿势，说一句升级台词。按住时不反应 */
  levelUp(): CheerAction | null {
    if (this.quiet()) return null;
    return { pose: "cheer", line: this.say("level"), sfx: "level" };
  }

  /** 一场结束：摆庆祝的姿势，放结算的音效，说一句结束台词。结束台词也守间隔，离上一句太近就只庆祝 */
  finish(early: boolean): CheerAction {
    this.ended = true;
    this.held = false;
    return { pose: "celebrate", line: this.say(early ? "early" : "done"), sfx: "done" };
  }

  /** 一次作答：换一个小动作，放一个短音效；连对或连错够了才说一句台词。按住时不计数也不出声 */
  answer(ok: boolean): CheerAction | null {
    if (this.quiet()) return null;
    if (ok) {
      this.streak++;
      this.errors = 0;
      if (this.countStreaks && this.streak % CHEER_RULES.streak === 0) return { pose: "cheer", line: this.say("streak"), sfx: "correct" };
      return { pose: "thumbs", line: null, sfx: "correct" };
    }
    this.streak = 0;
    this.errors++;
    if (this.countStreaks && this.errors % CHEER_RULES.errors === 0) return { pose: "comfort", line: this.say("comfort"), sfx: "wrong" };
    return { pose: "oops", line: null, sfx: "wrong" };
  }
}

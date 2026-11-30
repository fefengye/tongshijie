const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type Step = "same" | "down" | "up";

/**
 * 心理物理阶梯（2-down 1-up）：连对两次视差降一档（变难），错一次升一档（变容易）。
 * 稳定在约 70% 正确率的位置。前两次转向用大步快速逼近，之后改小步提高分辨率。
 * 阈值取最近几次转向点的几何平均，比"最后一次的值"稳得多。
 */
export class Staircase {
  private consecutiveCorrect = 0;
  private lastStep: 1 | -1 | 0 = 0;
  readonly reversals: number[] = [];
  value: number;

  constructor(readonly start: number, readonly min: number, readonly max: number) {
    this.value = start;
  }

  correct(): Step {
    this.consecutiveCorrect++;
    if (this.consecutiveCorrect < 2) return "same";
    this.consecutiveCorrect = 0;
    return this.step(-1);
  }

  wrong(): Step {
    this.consecutiveCorrect = 0;
    return this.step(1);
  }

  private step(dir: 1 | -1): Step {
    if (this.lastStep !== 0 && this.lastStep !== dir) this.reversals.push(this.value);
    this.lastStep = dir;
    const coarse = this.reversals.length < 2;
    this.value = clamp(this.value * (dir < 0 ? (coarse ? 0.65 : 0.8) : coarse ? 1.4 : 1.25), this.min, this.max);
    return dir < 0 ? "down" : "up";
  }

  /** 已经到上限了：没有更容易的档位可退 */
  get atMax(): boolean {
    return this.value >= this.max;
  }

  get threshold(): number {
    const recent = this.reversals.slice(-6);
    if (recent.length < 2) return this.value;
    return Math.exp(recent.reduce((sum, v) => sum + Math.log(v), 0) / recent.length);
  }
}

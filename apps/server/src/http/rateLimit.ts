export interface Rate {
  max: number;
  windowMs: number;
}

export const LOGIN_IP: Rate = { max: 30, windowMs: 15 * 60_000 };
export const LOGIN_EMAIL: Rate = { max: 10, windowMs: 15 * 60_000 };
export const REGISTER_IP: Rate = { max: 10, windowMs: 60 * 60_000 };

/**
 * 进程内的固定窗口限速：窗口内第 max 次之后开始拒绝，窗口过了重新计数。
 * 多实例部署时各算各的，上限会成倍放宽，到那时再换成共享存储。
 */
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  private now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** 记一次，并判断这次是否放行 */
  take(key: string, rate: Rate): { ok: boolean; retryAfterSec: number } {
    const now = this.now();
    const hit = this.hits.get(key);
    if (!hit || now >= hit.resetAt) {
      this.prune(now);
      this.hits.set(key, { count: 1, resetAt: now + rate.windowMs });
      return { ok: true, retryAfterSec: 0 };
    }
    hit.count++;
    if (hit.count <= rate.max) return { ok: true, retryAfterSec: 0 };
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((hit.resetAt - now) / 1000)) };
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private prune(now: number): void {
    if (this.hits.size < 1000) return;
    for (const [key, hit] of this.hits) if (now >= hit.resetAt) this.hits.delete(key);
  }
}

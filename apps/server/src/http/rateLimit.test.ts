import { describe, expect, test } from "vitest";
import { RateLimiter } from "./rateLimit.ts";

const RATE = { max: 3, windowMs: 10_000 };

describe("限速", () => {
  test("窗口内超过上限后拒绝，并告诉调用方多久后可以重试", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    for (let i = 0; i < 3; i++) expect(limiter.take("k", RATE).ok).toBe(true);
    const blocked = limiter.take("k", RATE);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(10);
    now = 10_000;
    expect(limiter.take("k", RATE).ok).toBe(true);
  });

  test("重试秒数随时间推移递减，至少为 1 秒", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    for (let i = 0; i < 4; i++) limiter.take("k", RATE);
    now = 4000;
    expect(limiter.take("k", RATE).retryAfterSec).toBe(6);
    now = 9999;
    expect(limiter.take("k", RATE).retryAfterSec).toBe(1);
  });

  test("reset 之后重新计数", () => {
    const limiter = new RateLimiter(() => 0);
    for (let i = 0; i < 4; i++) limiter.take("k", RATE);
    expect(limiter.take("k", RATE).ok).toBe(false);
    limiter.reset("k");
    expect(limiter.take("k", RATE).ok).toBe(true);
  });

  test("不同的 key 互不影响", () => {
    const limiter = new RateLimiter(() => 0);
    for (let i = 0; i < 4; i++) limiter.take("a", RATE);
    expect(limiter.take("a", RATE).ok).toBe(false);
    expect(limiter.take("b", RATE).ok).toBe(true);
  });
});

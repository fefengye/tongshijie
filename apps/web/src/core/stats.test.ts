import { beforeEach, describe, expect, it } from "vitest";
import type { SessionInput, SessionView } from "@eye/shared";
import { applyLocal, bestOf, bestStereo, clearStats, lastRange, minutesOfLastDays, playedOn, previous, stats, streakOf } from "./stats";
import { localDateOf } from "./storage";

const DAY = 86_400_000;

const view = (over: Partial<SessionView> = {}): SessionView => ({
  id: crypto.randomUUID(),
  gameId: "hold-converge",
  endedAt: new Date().toISOString(),
  localDate: localDateOf(),
  seconds: 180,
  score: 95,
  metrics: { peak: 12.5 },
  options: {},
  early: false,
  planId: null,
  planStep: null,
  imported: false,
  ...over,
});

const at = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString();
const day = (daysAgo: number) => localDateOf(Date.now() - daysAgo * DAY);

beforeEach(clearStats);

describe("汇总", () => {
  it("还没有汇总时各个查询给出安全的空值", () => {
    expect(bestOf(null, "g", "peak", "max")).toBeNull();
    expect(previous(null, "g", "peak")).toBeNull();
    expect(streakOf(null)).toBe(0);
    expect(minutesOfLastDays(null, 7)).toBe(0);
    expect(bestStereo(null, ["a"])).toBeNull();
    expect(lastRange(null)).toBeNull();
    expect(playedOn(null, "g")).toBe(false);
  });

  it("一场练完后本地汇总立刻更新：次数、时长、日历日、这个游戏的最近一场和极值", () => {
    applyLocal(view({ seconds: 120, metrics: { peak: 14, checks: 3 } }));
    const s = stats()!;
    expect(s.count).toBe(1);
    expect(s.seconds).toBe(120);
    expect(s.days).toEqual([day(0)]);
    expect(s.perDay[day(0)]).toEqual({ count: 1, seconds: 120 });
    expect(s.byGame["hold-converge"].last?.metrics).toEqual({ peak: 14, checks: 3 });
    expect(s.byGame["hold-converge"].best).toEqual({ peak: { max: 14, min: 14 }, checks: { max: 3, min: 3 } });
  });

  it("最佳成绩取各场的最大值或最小值，最小值不算 0", () => {
    applyLocal(view({ gameId: "near-balls", metrics: { threshold: 0 } }));
    applyLocal(view({ gameId: "near-balls", metrics: { threshold: 400 } }));
    applyLocal(view({ gameId: "near-balls", metrics: { threshold: 200 } }));
    expect(bestOf(stats(), "near-balls", "threshold", "min")).toBe(200);
    expect(bestOf(stats(), "near-balls", "threshold", "max")).toBe(400);
    // 之后的 0 不会把已有的最小值冲掉
    applyLocal(view({ gameId: "near-balls", metrics: { threshold: 0 } }));
    expect(bestOf(stats(), "near-balls", "threshold", "min")).toBe(200);
    // 别的游戏、别的指标互不影响
    expect(bestOf(stats(), "hidden-e", "threshold", "min")).toBeNull();
  });

  it("同一天多场累加，不同的日子各算各的", () => {
    applyLocal(view({ localDate: day(1), seconds: 60 }));
    applyLocal(view({ localDate: day(1), seconds: 120 }));
    applyLocal(view({ localDate: day(0), seconds: 30 }));
    expect(stats()!.perDay[day(1)]).toEqual({ count: 2, seconds: 180 });
    expect(stats()!.perDay[day(0)]).toEqual({ count: 1, seconds: 30 });
    expect(stats()!.days).toEqual([day(1), day(0)].sort());
  });

  it("连续天数：今天练过从今天算，今天没练则不中断昨天的连续记录", () => {
    applyLocal(view({ localDate: day(0) }));
    applyLocal(view({ localDate: day(1) }));
    applyLocal(view({ localDate: day(2) }));
    expect(streakOf(stats())).toBe(3);

    clearStats();
    applyLocal(view({ localDate: day(1) }));
    applyLocal(view({ localDate: day(2) }));
    expect(streakOf(stats())).toBe(2);

    clearStats();
    applyLocal(view({ localDate: day(3) }));
    expect(streakOf(stats())).toBe(0);
    // 以第 3 天的后一天为"今天"：今天没练，昨天练过
    expect(streakOf(stats(), day(2))).toBe(1);
  });

  it("最近 7 天的分钟数只算这 7 天", () => {
    applyLocal(view({ localDate: day(0), seconds: 60 }));
    applyLocal(view({ localDate: day(6), seconds: 120 }));
    applyLocal(view({ localDate: day(7), seconds: 600 }));
    expect(minutesOfLastDays(stats(), 7)).toBe(3);
    expect(minutesOfLastDays(stats(), 1)).toBe(1);
  });
});

describe("给下一局定起点", () => {
  it("取最近一场的值；最近一场没有这个指标或为 0 时是 null", () => {
    applyLocal(view({ metrics: { peak: 8 } }));
    applyLocal(view({ metrics: { peak: 14 } }));
    expect(previous(stats(), "hold-converge", "peak")).toBe(14);
    applyLocal(view({ metrics: { peak: 0 } }));
    expect(previous(stats(), "hold-converge", "peak")).toBeNull();
    expect(previous(stats(), "hold-converge", "bo")).toBeNull();
    expect(previous(stats(), "other", "peak")).toBeNull();
  });

  it("还没传上去的那一场也算，离线连着练时起点才接得上", () => {
    applyLocal(view({ metrics: { peak: 8 } }));
    const unsent: SessionInput[] = [
      { id: crypto.randomUUID(), gameId: "other", endedAt: Date.now(), localDate: day(0), seconds: 1, score: 0, metrics: { peak: 99 } },
      { id: crypto.randomUUID(), gameId: "hold-converge", endedAt: Date.now(), localDate: day(0), seconds: 1, score: 0, metrics: { peak: 20 } },
    ];
    expect(previous(stats(), "hold-converge", "peak", unsent)).toBe(20);
    expect(previous(stats(), "other", "peak", unsent)).toBe(99);
  });
});

describe("大厅要用的两个数", () => {
  it("立体视锐取几个立体视游戏里最小的", () => {
    applyLocal(view({ gameId: "near-balls", metrics: { threshold: 300 } }));
    applyLocal(view({ gameId: "hidden-e", metrics: { threshold: 120 } }));
    applyLocal(view({ gameId: "ring-depth", metrics: { threshold: 0 } }));
    expect(bestStereo(stats(), ["near-balls", "hidden-e", "ring-depth"])).toBe(120);
  });

  it("清晰单视范围取最近一场拉近推远的模糊点", () => {
    expect(lastRange(stats())).toBeNull();
    applyLocal(view({ gameId: "vergence-range", metrics: { bo: 18, bi: 7 } }));
    applyLocal(view({ gameId: "vergence-range", metrics: { bo: 20, bi: 6 } }));
    expect(lastRange(stats())).toEqual({ bo: 20, bi: 6 });
  });

  it("某个游戏今天练没练过，按本地日历日算", () => {
    applyLocal(view({ gameId: "trace-lines", endedAt: at(0) }));
    expect(playedOn(stats(), "trace-lines")).toBe(true);
    applyLocal(view({ gameId: "trace-lines", endedAt: at(2) }));
    expect(playedOn(stats(), "trace-lines")).toBe(false);
    expect(playedOn(stats(), "trace-lines", day(2))).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./settings";
import { bestMetric, dayKey, lastMetric, minutesOn, recordSession, streak, type Session } from "./storage";

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("设置存取", () => {
  it("没有存过时得到默认值", () => {
    expect(loadSettings(fakeStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it("存了再读，内容一致", () => {
    const storage = fakeStorage();
    const s = { ...DEFAULT_SETTINGS, redEye: "right" as const, distanceCm: 65, ready: true };
    saveSettings(s, storage);
    expect(loadSettings(storage)).toEqual(s);
  });

  it("坏掉的 JSON 回落到默认值而不是抛错", () => {
    expect(loadSettings(fakeStorage({ "eye-exercise/settings/v1": "{not json" }))).toEqual(DEFAULT_SETTINGS);
  });

  it("越界的字段被夹回合法范围，其余字段保留", () => {
    const raw = JSON.stringify({ redEye: "right", distanceCm: 9999, pxPerCm: "oops" });
    const s = loadSettings(fakeStorage({ "eye-exercise/settings/v1": raw }));
    expect(s.redEye).toBe("right");
    expect(s.distanceCm).toBe(150);
    expect(s.pxPerCm).toBe(DEFAULT_SETTINGS.pxPerCm);
  });
});

describe("训练记录", () => {
  const session = (gameId: string, at: number, metrics: Record<string, number>, seconds = 60): Session => ({
    id: `${gameId}-${at}`,
    gameId,
    at,
    seconds,
    score: 0,
    metrics,
  });

  it("追加并保留到存储里", () => {
    const storage = fakeStorage();
    recordSession({ gameId: "trace", seconds: 90, score: 50, metrics: { correct: 6 } }, storage);
    expect(load(storage).length).toBe(1);
    recordSession({ gameId: "trace", seconds: 60, score: 70, metrics: { correct: 9 } }, storage);
    const all = load(storage);
    expect(all.length).toBe(2);
    expect(all[0].score).toBe(50);
  });

  it("取最大值 / 最小值作为最佳，并忽略别的游戏", () => {
    const all = [
      session("hold", 1, { peak: 8 }),
      session("hold", 2, { peak: 14 }),
      session("hold", 3, { peak: 11 }),
      session("other", 4, { peak: 99 }),
    ];
    expect(bestMetric(all, "hold", "peak", "max")).toBe(14);
    expect(bestMetric(all, "hold", "peak", "min")).toBe(8);
    expect(bestMetric(all, "none", "peak", "max")).toBeNull();
  });

  it("最近一次的值用来定下一次的起点", () => {
    const all = [session("hold", 1, { peak: 8 }), session("hold", 2, { peak: 14 })];
    expect(lastMetric(all, "hold", "peak")).toBe(14);
    expect(lastMetric(all, "hold", "missing")).toBeNull();
  });

  it("按本地日期统计当天分钟数", () => {
    const today = dayKey(Date.now());
    const all = [session("a", today + 1000, {}, 120), session("b", today + 2000, {}, 60), session("c", today - 1, {}, 999)];
    expect(minutesOn(all, today)).toBeCloseTo(3);
  });

  it("连续天数：今天练过从今天算，没练则不中断昨天的连续记录", () => {
    const DAY = 86400000;
    const now = Date.now();
    const t0 = dayKey(now);
    const two = [session("a", t0, {}), session("a", t0 - DAY, {})];
    expect(streak(two, now)).toBe(2);
    expect(streak([session("a", t0 - DAY, {}), session("a", t0 - 2 * DAY, {})], now)).toBe(2);
    expect(streak([session("a", t0 - 2 * DAY, {})], now)).toBe(0);
  });
});

function load(storage: Storage): Session[] {
  return JSON.parse(storage.getItem("eye-exercise/sessions/v1") ?? "[]");
}

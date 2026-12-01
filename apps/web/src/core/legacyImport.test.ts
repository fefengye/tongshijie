import { describe, expect, it } from "vitest";
import { importableOf, toInputs } from "./legacyImport";
import { localDateOf, type LegacySession } from "./storage";

const at = Date.UTC(2026, 10, 15, 8);

const old = (over: Partial<LegacySession> = {}): LegacySession => ({ gameId: "trace-lines", at, seconds: 90, score: 50, metrics: { correct: 6 }, ...over });

describe("导入旧版本的本机记录", () => {
  it("只导入游戏 ID 还认得、时间说得通的记录", () => {
    const now = Date.now();
    const all = [
      old(),
      old({ gameId: "no-such-game" }),
      old({ at: 0 }),
      old({ at: now + 1000 }),
      old({ at: Number.NaN }),
      old({ seconds: Number.NaN }),
    ];
    expect(importableOf(all, (id) => id === "trace-lines", now)).toEqual([old()]);
  });

  it("转成上报的格式：新的 id、按本地日历算日期、越界的数值收回来、坏指标丢掉", () => {
    const [s] = toInputs([
      old({ seconds: 999999, score: -5e7, metrics: { correct: 6, broken: "x" as unknown as number, nan: Number.NaN } }),
    ]);
    expect(s).toMatchObject({
      gameId: "trace-lines",
      endedAt: at,
      localDate: localDateOf(at),
      seconds: 3 * 3600,
      score: -1_000_000,
      metrics: { correct: 6 },
      options: {},
      early: false,
      settingsSnapshot: null,
    });
    expect(s.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

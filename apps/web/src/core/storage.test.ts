import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, applyGlasses, loadSettings, resetDeviceSettings, saveGlassesLocally, saveSettings } from "./settings";
import { clearLegacySessions, daysBefore, LEGACY_SESSIONS_KEY, loadLegacySessions, localDateOf } from "./storage";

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

describe("眼镜设置和本机设置分开", () => {
  it("账号上的眼镜设置写进本机时，观看距离和尺子校准保持不变", () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, distanceCm: 65, pxPerCm: 44, ready: true }, storage);
    applyGlasses({ redEye: "right", filter: "red-green", level: { left: 0.5, right: 0.8 } }, storage);
    expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, redEye: "right", filter: "red-green", level: { left: 0.5, right: 0.8 }, distanceCm: 65, pxPerCm: 44, ready: true });
  });

  it("只改传了的那一项眼镜设置", () => {
    const storage = fakeStorage();
    saveSettings(DEFAULT_SETTINGS, storage);
    saveGlassesLocally({ redEye: "right" }, storage);
    expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, redEye: "right" });
    saveGlassesLocally({ level: { left: 0.6, right: 0.7 } }, storage);
    expect(loadSettings(storage)).toMatchObject({ redEye: "right", level: { left: 0.6, right: 0.7 }, filter: "red-cyan" });
  });

  it("恢复本机设置只重置距离、尺子和准备状态，眼镜设置保留", () => {
    const storage = fakeStorage();
    saveSettings({ ...DEFAULT_SETTINGS, redEye: "right", distanceCm: 65, pxPerCm: 44, ready: true }, storage);
    resetDeviceSettings(storage);
    expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, redEye: "right" });
  });
});

describe("旧版本留在本机的训练记录", () => {
  it("读得出旧记录，坏掉的条目被丢掉", () => {
    const raw = JSON.stringify([
      { gameId: "trace-lines", at: 1700000000000, seconds: 90, score: 50, metrics: { correct: 6 } },
      { at: 1700000000000 },
      "junk",
      null,
    ]);
    expect(loadLegacySessions(fakeStorage({ [LEGACY_SESSIONS_KEY]: raw }))).toEqual([{ gameId: "trace-lines", at: 1700000000000, seconds: 90, score: 50, metrics: { correct: 6 } }]);
    expect(loadLegacySessions(fakeStorage({ [LEGACY_SESSIONS_KEY]: "{not json" }))).toEqual([]);
  });

  it("导入后清掉本机的旧记录", () => {
    const storage = fakeStorage({ [LEGACY_SESSIONS_KEY]: "[]" });
    clearLegacySessions(storage);
    expect(storage.getItem(LEGACY_SESSIONS_KEY)).toBeNull();
  });

  it("按本地日历算日期，并能在日历日上往前数", () => {
    expect(localDateOf(new Date(2026, 0, 5, 23, 59).getTime())).toBe("2026-01-05");
    expect(daysBefore("2026-03-01", 1)).toBe("2026-02-28");
    expect(daysBefore("2026-01-01", 3)).toBe("2025-12-29");
    expect(daysBefore("2024-03-10", 9)).toBe("2024-03-01");
  });
});

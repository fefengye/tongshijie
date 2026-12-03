import { describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "./settings";

type Memory = Pick<Storage, "getItem" | "setItem">;

function memory(initial: Record<string, string> = {}): Memory {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("声音和加油形象的开关", () => {
  it("新设备上两个都默认开启", () => {
    expect(loadSettings(memory())).toMatchObject({ sound: true, mascot: true });
  });

  it("关掉以后再读，还是关着的", () => {
    const storage = memory();
    saveSettings({ ...loadSettings(storage), sound: false, mascot: false }, storage);
    expect(loadSettings(storage)).toMatchObject({ sound: false, mascot: false });
  });

  it("存了不是开关的值，回落到默认的开启", () => {
    const raw = JSON.stringify({ sound: "no", mascot: 0 });
    expect(loadSettings(memory({ "eye-exercise/settings/v1": raw }))).toMatchObject({ sound: true, mascot: true });
  });
});

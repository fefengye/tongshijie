import { describe, expect, it } from "vitest";
import { loadSettings, saveDeviceLocally, saveGlassesLocally, saveSettings } from "./settings";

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

describe("本机设置和眼镜设置各改各的", () => {
  it("改本机的一项，眼镜那三项保持存储里的", () => {
    const storage = memory();
    saveGlassesLocally({ redEye: "right", filter: "red-green" }, storage);
    const next = saveDeviceLocally({ distanceCm: 60 }, storage);
    expect(next).toMatchObject({ distanceCm: 60, redEye: "right", filter: "red-green" });
    expect(loadSettings(storage)).toMatchObject({ distanceCm: 60, redEye: "right", filter: "red-green" });
  });

  it("改眼镜的一项，本机那几项保持存储里的", () => {
    const storage = memory();
    saveDeviceLocally({ distanceCm: 65, sound: false }, storage);
    const next = saveGlassesLocally({ redEye: "right" }, storage);
    expect(next).toMatchObject({ redEye: "right", distanceCm: 65, sound: false });
  });
});

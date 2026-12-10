import { describe, expect, it } from "vitest";
import { phoriaName, phoriaOf } from "./phoria";

describe("隐斜类型", () => {
  it("资料里没选过、或者还没有资料，都算还没确定", () => {
    expect(phoriaOf({ phoria: null })).toBe("unset");
    expect(phoriaOf(undefined)).toBe("unset");
    expect(phoriaOf({ phoria: "exo" })).toBe("exo");
    expect(phoriaOf({ phoria: "eso" })).toBe("eso");
  });

  it("标题里写全称，还没确定时写「练习」", () => {
    expect(phoriaName("exo")).toBe("外隐斜");
    expect(phoriaName("eso")).toBe("内隐斜");
    expect(phoriaName("unset")).toBe("练习");
  });
});

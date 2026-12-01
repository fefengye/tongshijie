import { describe, expect, test } from "vitest";
import { displayInvite, generateInvite, normalizeInvite } from "./invites.ts";

describe("邀请码", () => {
  test("生成形如 ABCDE-FGHJK 的码，不含 0/O、1/I 这些容易混淆的字符", () => {
    for (let i = 0; i < 50; i++) expect(generateInvite()).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
  });

  test("规整用户输入：去掉空格和连字符、转大写", () => {
    expect(normalizeInvite(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(normalizeInvite("ABCDE FGHJK")).toBe("ABCDEFGHJK");
    expect(normalizeInvite(undefined)).toBeNull();
    expect(normalizeInvite("")).toBeNull();
    expect(normalizeInvite("短")).toBeNull();
    expect(normalizeInvite("有问题的码!")).toBeNull();
  });

  test("显示时在中间加连字符", () => {
    expect(displayInvite("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
    expect(displayInvite("ABC")).toBe("ABC");
  });
});

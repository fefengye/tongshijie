import { describe, expect, test } from "vitest";
import { hashPassword, verifyPassword } from "./password.ts";

describe("密码哈希", () => {
  test("同一个密码两次哈希的结果不同（盐是随机的），但都能校验通过", async () => {
    const a = await hashPassword("pupil-train-88");
    const b = await hashPassword("pupil-train-88");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    await expect(verifyPassword("pupil-train-88", a)).resolves.toBe(true);
    await expect(verifyPassword("pupil-train-88", b)).resolves.toBe(true);
  });

  test("密码不对返回 false", async () => {
    const stored = await hashPassword("pupil-train-88");
    await expect(verifyPassword("pupil-train-8", stored)).resolves.toBe(false);
    await expect(verifyPassword("Pupil-train-88", stored)).resolves.toBe(false);
    await expect(verifyPassword("", stored)).resolves.toBe(false);
  });

  test("存储格式损坏时返回 false，不抛错", async () => {
    for (const broken of ["", "garbage", "scrypt$1$1$1", "bcrypt$12$a$b", "scrypt$abc$8$1$AAAA$BBBB", "scrypt$1$8$1$AAAA$BBBB"]) {
      await expect(verifyPassword("pupil-train-88", broken)).resolves.toBe(false);
    }
  });

  test("哈希里不含密码本身", async () => {
    const stored = await hashPassword("pupil-train-88");
    expect(stored).not.toContain("pupil-train-88");
    expect(stored).not.toContain(Buffer.from("pupil-train-88").toString("base64url"));
  });
});

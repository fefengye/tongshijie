import { describe, expect, test } from "vitest";
import { explainDatabaseError } from "./client.ts";

describe("启动失败的说明", () => {
  const wrapped = (code: string) => ({ cause: { cause: { code } } });

  test("权限不够时告诉用户改数据库的所有者", () => {
    expect(explainDatabaseError(wrapped("42501"))).toContain("ALTER DATABASE");
  });

  test("账号密码不对、库不存在、连不上、主机名不对，各有一句说明", () => {
    expect(explainDatabaseError(wrapped("28P01"))).toContain(".env.local");
    expect(explainDatabaseError(wrapped("3D000"))).toContain("不存在");
    expect(explainDatabaseError(wrapped("ECONNREFUSED"))).toContain("PostgreSQL");
    expect(explainDatabaseError(wrapped("ENOTFOUND"))).toContain("主机名");
  });

  test("认不出来的错误不给说明，没有错误码的非对象也一样", () => {
    expect(explainDatabaseError(new Error("别的错误"))).toBeNull();
    expect(explainDatabaseError(null)).toBeNull();
    expect(explainDatabaseError("boom")).toBeNull();
  });
});

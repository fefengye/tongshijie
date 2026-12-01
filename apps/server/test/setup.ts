import type { TestProject } from "vitest/node";
import { runMigrations } from "../src/db/migrate.ts";
import { loadConfig } from "../src/env.ts";

/** 测试库的连接串，并确认它的名字以 _test 结尾——清表只会发生在名字一眼可辨的测试库上 */
export function testDbUrl(): string {
  const url = loadConfig().testDatabaseUrl;
  if (!url) throw new Error("缺少 TEST_DATABASE_URL：服务端测试需要一个 PostgreSQL 测试库");
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/_test$/.test(name)) {
    throw new Error(`测试库的名字必须以 _test 结尾（现在是 ${name}），避免把正式库当成测试库清空`);
  }
  return url;
}

/** 所有测试文件之前：把表结构迁移到测试库 */
export default async function setup(_project: TestProject): Promise<void> {
  await runMigrations(testDbUrl());
}

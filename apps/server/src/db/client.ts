import { drizzle, type NodePgDatabase, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { loadConfig } from "../env.ts";
import * as schema from "./schema.ts";

/** 连接池和事务对象都满足这个类型，所以读写函数可以两者通用 */
export type Db = PgDatabase<NodePgQueryResultHKT, typeof schema>;

/** 建一个带连接池的句柄。应用里用 db()，测试和脚本里按需另建 */
export function createDb(url: string): { db: NodePgDatabase<typeof schema>; pool: Pool } {
  const pool = new Pool({ connectionString: url, max: 10 });
  return { db: drizzle(pool, { schema }), pool };
}

let app: { db: NodePgDatabase<typeof schema>; pool: Pool } | null = null;

/** 进程内共享的句柄，连接串来自配置 */
export function db(): Db {
  app ??= createDb(loadConfig().databaseUrl);
  return app.db;
}

export async function closeDb(): Promise<void> {
  if (!app) return;
  const { pool } = app;
  app = null;
  await pool.end();
}

/** 启动时常见的数据库问题，翻译成能照着做的说明。认不出来返回 null */
export function explainDatabaseError(err: unknown): string | null {
  // 错误常常被包了几层，真正的错误码在最里面
  let code: string | undefined;
  for (let e = err; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    const c = (e as { code?: unknown }).code;
    if (typeof c === "string") code = c;
  }
  switch (code) {
    case "42501":
      return "数据库账号没有建表或写入的权限。请用超级用户把数据库的所有者改成这个账号：ALTER DATABASE 你的库 OWNER TO 你的账号;";
    case "28P01":
      return "数据库账号不存在或密码不对，请检查 .env.local 里的连接串。";
    case "3D000":
      return "连接串里的数据库不存在，请先建库。";
    case "ECONNREFUSED":
      return "连不上数据库，请确认 PostgreSQL 已经启动，连接串里的地址和端口正确。";
    case "ENOTFOUND":
      return "连接串里的主机名解析不了。";
    default:
      return null;
  }
}

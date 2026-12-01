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

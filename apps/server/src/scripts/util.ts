import { createDb } from "../db/client.ts";
import { loadConfig } from "../env.ts";

/** 命令行脚本共用的开场白：读配置、连正式库 */
export function openDb() {
  const config = loadConfig();
  return { config, ...createDb(config.databaseUrl) };
}

export function done(pool: { end: () => Promise<void> }): void {
  void pool.end();
}

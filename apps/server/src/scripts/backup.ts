// 把正式库导出成一个 SQL 文件，恢复时用 psql 执行它即可。
//   pnpm backup [输出目录]     默认写到仓库根目录的 backups/（不进 git）
// 需要能找到 pg_dump：在 PATH 里，或者用环境变量 PG_DUMP 指定完整路径。
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { dumpDatabase } from "../services/backup.ts";
import { REPO_ROOT, loadConfig } from "../env.ts";

const config = loadConfig();
const dir = path.resolve(process.argv[2] ?? path.join(REPO_ROOT, "backups"));
mkdirSync(dir, { recursive: true });

const d = new Date();
const p = (n: number) => String(n).padStart(2, "0");
const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
const file = path.join(dir, `eye-exercise-${stamp}.sql`);

try {
  await dumpDatabase(config.databaseUrl, file);
  console.log(`已导出到 ${file}（${Math.round(statSync(file).size / 1024)} KB）`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

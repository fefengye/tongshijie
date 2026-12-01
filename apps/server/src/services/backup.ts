import { spawn } from "node:child_process";

/** 把连接串拆成 pg_dump / psql 认的环境变量，密码不用出现在命令行上 */
export function pgEnv(url: string, base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const u = new URL(url);
  const env: NodeJS.ProcessEnv = { ...base };
  if (u.hostname) env.PGHOST = u.hostname;
  if (u.port) env.PGPORT = u.port;
  if (u.username) env.PGUSER = decodeURIComponent(u.username);
  if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
  env.PGDATABASE = u.pathname.replace(/^\//, "");
  return env;
}

/** 用 pg_dump 把数据库导出成一个纯文本的 SQL 文件 */
export function dumpDatabase(url: string, outFile: string, pgDump = process.env.PG_DUMP ?? "pg_dump"): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(pgDump, ["--format=p", "--no-owner", "--no-privileges", "--file", outFile], { env: pgEnv(url), stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (err) =>
      reject(new Error(`运行不了 pg_dump（${pgDump}）。请把它所在的目录加进 PATH，或者用环境变量 PG_DUMP 指定它的完整路径。\n${err.message}`)),
    );
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`pg_dump 失败（退出码 ${code}）：\n${stderr}`))));
  });
}

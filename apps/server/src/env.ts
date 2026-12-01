import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

/** apps/server/src/ → apps/server/ → 仓库根目录 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(HERE, "..");
export const REPO_ROOT = path.resolve(SERVER_ROOT, "../..");

const DAY = 86_400_000;

/** 读最简单的 KEY=VALUE 文件，够 .env.local 用 */
function readEnvFile(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const quoted = /^(["'])(.*)\1$/.exec(m[2]);
    out[m[1]] = quoted ? quoted[2] : m[2];
  }
  return out;
}

/** 已有的环境变量优先，缺的从仓库根目录的 .env.local 补（这个文件不进 git） */
export function loadEnv(): NodeJS.ProcessEnv {
  const file = path.join(REPO_ROOT, ".env.local");
  for (const [k, v] of Object.entries(readEnvFile(file))) process.env[k] ??= v;
  return process.env;
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** 监听地址。默认所有网卡，局域网里的家人朋友也能访问 */
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string({ error: "缺少 DATABASE_URL" }).min(1, "缺少 DATABASE_URL"),
  TEST_DATABASE_URL: z.string().min(1).optional(),
  /** 走 HTTPS 时设为 true，Cookie 只在加密连接上发送 */
  COOKIE_SECURE: z.stringbool().default(false),
  /** invite = 凭邀请码注册；open = 开放注册 */
  REGISTRATION_MODE: z.enum(["invite", "open"]).default("invite"),
  /** 登录有效期（天），访问时自动续期 */
  SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** 是否由这个进程托管构建好的页面（pnpm start 会打开） */
  SERVE_WEB: z.stringbool().default(false),
});

export type RegistrationMode = "invite" | "open";

export interface Config {
  env: "development" | "production" | "test";
  port: number;
  host: string;
  databaseUrl: string;
  testDatabaseUrl: string | null;
  cookieSecure: boolean;
  registrationMode: RegistrationMode;
  sessionTtlMs: number;
  serveWeb: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = loadEnv()): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("；");
    throw new Error(`配置有误（环境变量或 .env.local）：${detail}`);
  }
  const v = parsed.data;
  return {
    env: v.NODE_ENV ?? "development",
    port: v.PORT,
    host: v.HOST,
    databaseUrl: v.DATABASE_URL,
    testDatabaseUrl: v.TEST_DATABASE_URL ?? null,
    cookieSecure: v.COOKIE_SECURE,
    registrationMode: v.REGISTRATION_MODE,
    sessionTtlMs: v.SESSION_DAYS * DAY,
    serveWeb: v.SERVE_WEB,
  };
}

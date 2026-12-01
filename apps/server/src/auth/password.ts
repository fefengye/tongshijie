import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const MAX_MEMORY = 64 * 1024 * 1024;

/** 异步版 scrypt：在线程池里算，不会卡住事件循环 */
function derive(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/**
 * scrypt 参数。N 每翻一倍，内存和耗时也跟着翻一倍；
 * 内存上限必须不小于 128 · N · r，否则 Node 会拒绝执行。
 */
const N = 32768;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** 存储格式：scrypt$N$r$p$盐$哈希，参数跟着哈希走，以后调参不影响旧数据 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAX_MEMORY });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** 格式不对、参数离谱、校验不过，一律返回 false，不抛错 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (![n, r, p].every((v) => Number.isInteger(v) && v >= 1) || n > 2 ** 20 || n * r > 2 ** 22) return false;
  try {
    const salt = Buffer.from(parts[4], "base64url");
    const expected = Buffer.from(parts[5], "base64url");
    if (!salt.length || !expected.length) return false;
    const key = await derive(password, salt, expected.length, { N: n, r, p, maxmem: MAX_MEMORY });
    return key.length === expected.length && timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

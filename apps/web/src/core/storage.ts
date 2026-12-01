/**
 * 旧版本把训练记录存在浏览器本地。现在记录上传到账号下，
 * 这里只留下一次性导入要用的读取，以及按本地日历算日期的小工具。
 */
export interface LegacySession {
  gameId: string;
  /** 结束时间，epoch 毫秒 */
  at: number;
  seconds: number;
  score: number;
  metrics: Record<string, number>;
}

export const LEGACY_SESSIONS_KEY = "eye-exercise/sessions/v1";

type Readable = Pick<Storage, "getItem">;
type Removable = Pick<Storage, "removeItem">;

function sanitize(raw: unknown): LegacySession[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is LegacySession =>
      !!s &&
      typeof s === "object" &&
      typeof (s as LegacySession).gameId === "string" &&
      typeof (s as LegacySession).at === "number",
  );
}

/** 读出旧版本留在本机的训练记录，坏数据会被丢掉 */
export function loadLegacySessions(storage: Readable = localStorage): LegacySession[] {
  try {
    const text = storage.getItem(LEGACY_SESSIONS_KEY);
    return sanitize(text ? JSON.parse(text) : []);
  } catch {
    return [];
  }
}

export function clearLegacySessions(storage: Removable = localStorage): void {
  try {
    storage.removeItem(LEGACY_SESSIONS_KEY);
  } catch {
    // 存储本来就不可用时没有东西可清
  }
}

/** 设备上的日历日，YYYY-MM-DD。一场训练算"哪一天"由它决定 */
export function localDateOf(at = Date.now()): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 某个日历日往前数 n 天 */
export function daysBefore(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() - n);
  return localDateOf(d.getTime());
}

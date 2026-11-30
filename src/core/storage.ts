export interface Session {
  id: string;
  gameId: string;
  /** 结束时间，epoch 毫秒 */
  at: number;
  seconds: number;
  score: number;
  metrics: Record<string, number>;
}

const KEY = "eye-exercise/sessions/v1";
const MAX_SESSIONS = 2000;

type Readable = Pick<Storage, "getItem">;
type Writable = Pick<Storage, "setItem">;

function sanitize(raw: unknown): Session[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is Session =>
      !!s &&
      typeof s === "object" &&
      typeof (s as Session).gameId === "string" &&
      typeof (s as Session).at === "number",
  );
}

export function loadSessions(storage: Readable = localStorage): Session[] {
  try {
    const text = storage.getItem(KEY);
    return sanitize(text ? JSON.parse(text) : []);
  } catch {
    return [];
  }
}

export function recordSession(
  s: Omit<Session, "id" | "at">,
  storage: Writable = localStorage,
): Session {
  const session: Session = { ...s, id: Math.random().toString(36).slice(2), at: Date.now() };
  try {
    const all = loadSessions(storage as Storage);
    all.push(session);
    storage.setItem(KEY, JSON.stringify(all.slice(-MAX_SESSIONS)));
  } catch {
    // 存储不可用时这次成绩不落盘，但不影响训练本身
  }
  return session;
}

export function forGame(sessions: Session[], gameId: string): Session[] {
  return sessions.filter((s) => s.gameId === gameId);
}

/** 某个指标的历史最佳。dir = "max" 表示越大越好，"min" 表示越小越好 */
export function bestMetric(
  sessions: Session[],
  gameId: string,
  key: string,
  dir: "max" | "min",
): number | null {
  let best: number | null = null;
  for (const s of sessions) {
    if (s.gameId !== gameId) continue;
    const v = s.metrics[key];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    // "越小越好"的指标里 0 表示没测出来，不算成绩
    if (dir === "min" && v <= 0) continue;
    if (best === null || (dir === "max" ? v > best : v < best)) best = v;
  }
  return best;
}

/** 最近一次有该指标的成绩，用来给下一次训练定起点 */
export function lastMetric(sessions: Session[], gameId: string, key: string): number | null {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const v = sessions[i].metrics[key];
    if (sessions[i].gameId === gameId && typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

/** 本地时区某一天零点的时间戳 */
export function dayKey(at = Date.now()): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const DAY = 24 * 60 * 60 * 1000;

/** 当天训练了多少分钟 */
export function minutesOn(sessions: Session[], day: number): number {
  let sec = 0;
  for (const s of sessions) if (dayKey(s.at) === day) sec += s.seconds;
  return sec / 60;
}

/** 连续训练天数（今天练过从今天算起，否则从昨天算起） */
export function streak(sessions: Session[], today = Date.now()): number {
  const days = new Set(sessions.map((s) => dayKey(s.at)));
  let cursor = days.has(dayKey(today)) ? dayKey(today) : dayKey(today) - DAY;
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor -= DAY;
  }
  return n;
}

export function clearSessions(storage: Pick<Storage, "removeItem"> = localStorage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // 存储本来就不可用时没有东西可清
  }
}

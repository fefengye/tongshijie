import type { SessionInput, SessionView, Stats } from "@eye/shared";
import { client, request } from "./api";
import { daysBefore, localDateOf } from "./storage";

let cache: Stats | null = null;
const listeners = new Set<() => void>();

function set(next: Stats | null): void {
  cache = next;
  for (const fn of listeners) fn();
}

/** 当前账号的汇总。没登录或还没取到时是 null */
export function stats(): Stats | null {
  return cache;
}

export function clearStats(): void {
  set(null);
}

/** 汇总变化时调用。返回取消订阅的函数 */
export function onStats(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 从服务器取汇总 */
export async function loadStats(): Promise<Stats> {
  const next = await request(() => client.api.stats.$get());
  set(next);
  return next;
}

/** 一场刚练完先在本地把汇总补上，大厅和下一局的起点立刻就是新的 */
export function applyLocal(s: SessionView): void {
  set(apply(cache, s));
}

function apply(prev: Stats | null, s: SessionView): Stats {
  const base: Stats = prev ?? { count: 0, seconds: 0, days: [], perDay: {}, byGame: {} };
  const day = s.localDate;
  const perDay = base.perDay[day] ?? { count: 0, seconds: 0 };
  const game = base.byGame[s.gameId] ?? { last: null, best: {} };
  const best = { ...game.best };
  for (const [key, value] of Object.entries(s.metrics)) {
    const was = best[key];
    best[key] = {
      max: was ? Math.max(was.max, value) : value,
      // 最小值不算 0；还没有正数时是 null
      min: value <= 0 ? (was?.min ?? null) : was?.min == null ? value : Math.min(was.min, value),
    };
  }
  return {
    count: base.count + 1,
    seconds: base.seconds + s.seconds,
    days: base.days.includes(day) ? base.days : [...base.days, day].sort(),
    perDay: { ...base.perDay, [day]: { count: perDay.count + 1, seconds: perDay.seconds + s.seconds } },
    byGame: { ...base.byGame, [s.gameId]: { last: { endedAt: s.endedAt, metrics: s.metrics }, best } },
  };
}

/** 某个指标的历史最佳。"越小越好"的指标里 0 不算成绩 */
export function bestOf(all: Stats | null, gameId: string, key: string, dir: "max" | "min"): number | null {
  const b = all?.byGame[gameId]?.best[key];
  if (!b) return null;
  return dir === "max" ? b.max : b.min;
}

/**
 * 最近一次这个游戏的这个指标，用来给下一次训练定起点。没有或为 0 返回 null。
 * 还没传上去的那几场也算，离线连着练时起点才接得上。
 */
export function previous(all: Stats | null, gameId: string, metric: string, unsent: SessionInput[] = []): number | null {
  const pending = unsent.findLast((s) => s.gameId === gameId);
  const metrics = pending ? pending.metrics : all?.byGame[gameId]?.last?.metrics;
  const v = metrics?.[metric];
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

/** 某个日历日练了多少秒 */
export function secondsOn(all: Stats | null, day: string): number {
  return all?.perDay[day]?.seconds ?? 0;
}

/** 从某个日历日起往前数 n 天（含当天）一共练了多少分钟 */
export function minutesOfLastDays(all: Stats | null, n: number, today = localDateOf()): number {
  let sec = 0;
  for (let i = 0; i < n; i++) sec += secondsOn(all, daysBefore(today, i));
  return Math.floor(sec / 60);
}

/** 连续训练天数：今天练过从今天算起，否则从昨天算起 */
export function streakOf(all: Stats | null, today = localDateOf()): number {
  const days = new Set(all?.days ?? []);
  let n = 0;
  let cursor = days.has(today) ? today : daysBefore(today, 1);
  while (days.has(cursor)) {
    n++;
    cursor = daysBefore(cursor, 1);
  }
  return n;
}

/** 立体视锐的历史最好值（角秒）：几个立体视游戏里最小的。还没测出来返回 null */
export function bestStereo(all: Stats | null, gameIds: string[]): number | null {
  const values = gameIds.map((id) => bestOf(all, id, "threshold", "min")).filter((v): v is number => v !== null);
  return values.length ? Math.min(...values) : null;
}

/** 最近一场「拉近推远」测到的模糊点：散开和集合两个方向 */
export function lastRange(all: Stats | null, gameId = "vergence-range"): { bo: number; bi: number } | null {
  const m = all?.byGame[gameId]?.last?.metrics;
  return m ? { bo: m.bo ?? 0, bi: m.bi ?? 0 } : null;
}

/** 某个游戏在某个日历日有没有练过 */
export function playedOn(all: Stats | null, gameId: string, day = localDateOf()): boolean {
  const at = all?.byGame[gameId]?.last?.endedAt;
  return !!at && localDateOf(Date.parse(at)) === day;
}

/** 页面里直接用的版本：读当前缓存 */
export const now = {
  bestOf: (gameId: string, key: string, dir: "max" | "min") => bestOf(stats(), gameId, key, dir),
  minutesToday: () => minutesOfLastDays(stats(), 1),
  minutesWeek: () => minutesOfLastDays(stats(), 7),
  streak: () => streakOf(stats()),
  bestStereo: (gameIds: string[]) => bestStereo(stats(), gameIds),
  lastRange: (gameId?: string) => lastRange(stats(), gameId),
  playedOn: (gameId: string, day?: string) => playedOn(stats(), gameId, day),
};

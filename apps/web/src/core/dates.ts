/** 年月的工具，YYYY-MM */

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** 月份往前或往后挪几个月 */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/** 这个月第一天前面要空几格（周一起始） */
export function leadingBlanks(month: string): number {
  const [y, m] = month.split("-").map(Number);
  const weekday = new Date(y, m - 1, 1).getDay();
  return (weekday + 6) % 7;
}

/** 周日起始的星期几 → 周一起始的下标（0 = 周一） */
export const mondayIndex = (weekday: number): number => (weekday + 6) % 7;

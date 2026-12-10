import { PHORIA_NAMES } from "@eye/shared";
import type { PhoriaChoice } from "../core/phoria";
import { isFocusSide, type Side } from "./tips";
import { CATEGORIES, type Category, type Difficulty, type GameDef } from "./types";

/** 类别的筛选项：全部，加上三个类别 */
export type Filter = "all" | Category;

/** 筛选、搜索和排序用得到的一个游戏的几项文字 */
export type Card = Pick<GameDef, "category" | "name" | "en" | "blurb" | "difficulty"> & Partial<Pick<GameDef, "side">>;

export const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: "all", label: "全部" },
  ...CATEGORIES.map((c) => ({ value: c.id, label: c.name })),
];

/** 搜一个游戏时会用到的文字：名字、英文名、一句话说明 */
export const searchText = (def: Card): string => `${def.name} ${def.en} ${def.blurb}`.toLowerCase();

/** 这张卡片在当前的类别和关键词下显不显示 */
export function matches(def: Card, cat: Filter, query: string): boolean {
  if (cat !== "all" && def.category !== cat) return false;
  const q = query.trim().toLowerCase();
  return !q || searchText(def).includes(q);
}

const RANK: Record<Difficulty, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** 难度低的在前，难度相同的保持原来的顺序 */
export function byDifficulty<T extends Pick<Card, "difficulty">>(games: ReadonlyArray<T>): T[] {
  return [...games].sort((a, b) => RANK[a.difficulty] - RANK[b.difficulty]);
}

/** 小节：双眼融合里的三段。集合是向内对眼，散开是向外放松，综合是两边都练 */
export type Sub = Side | "mixed";

const SUBS: Record<Sub, { name: string; line: string }> = {
  converge: { name: "集合", line: "向内对眼，把两只眼的画面在近处合成一个" },
  diverge: { name: "散开", line: "像看远处一样放松，把两只眼的画面在远处合成一个" },
  mixed: { name: "综合", line: "向内向外都练：先找到清晰单一的范围，再在范围里来回练" },
};

/** 三个小节的先后：这个人要重点练的一侧排第一，综合排在中间。还没确定隐斜类型时按集合、散开、综合 */
const SUB_ORDER: Record<PhoriaChoice, Sub[]> = {
  exo: ["converge", "mixed", "diverge"],
  eso: ["diverge", "mixed", "converge"],
  unset: ["converge", "diverge", "mixed"],
};

/** 小节下面的一句话。哪一侧是重点只有一条规则（tips.ts 的 isFocusSide）：是重点就写明，不是就说明维持即可 */
export function subLine(sub: Sub, phoria: PhoriaChoice): string {
  const { line } = SUBS[sub];
  if (sub === "mixed" || phoria === "unset") return line;
  const name = PHORIA_NAMES[phoria];
  return isFocusSide(sub, phoria) ? `${line}。${name}以这一侧为重点` : `${line}。${name}在这一侧维持就行`;
}

/** 一小节里要显示的游戏。整个类别不分小节时只有一段，name 是空的，页面上不出小标题 */
export interface SubSection<T> {
  id: Sub | "";
  name: string;
  line: string;
  games: T[];
}

export interface CategorySection<T> {
  id: Category;
  name: string;
  line: string;
  subs: SubSection<T>[];
}

/** 每一类里自己的游戏，按选中的类别和关键词筛过。顺序照三个类别，一类都没有的不返回 */
function ofCategory<T extends Card>(games: ReadonlyArray<T>, cat: Filter, query: string): Array<{ category: (typeof CATEGORIES)[number]; list: T[] }> {
  return CATEGORIES.flatMap((category) => {
    const list = games.filter((g) => g.category === category.id && matches(g, cat, query));
    return list.length ? [{ category, list }] : [];
  });
}

/** 只按类别排（首页用）：类别里难度低的在前 */
export function byCategory<T extends Card>(games: ReadonlyArray<T>, cat: Filter, query: string): Array<{ id: Category; name: string; line: string; games: T[] }> {
  return ofCategory(games, cat, query).map(({ category, list }) => ({ id: category.id, name: category.name, line: category.line, games: byDifficulty(list) }));
}

/**
 * 训练游戏页的排法：类别和难度跟 byCategory 一样。双眼融合再分成三个小节，先后按隐斜类型排；
 * 别的小节没有游戏时不出这一小节。
 */
export function catalog<T extends Card>(games: ReadonlyArray<T>, cat: Filter, query: string, phoria: PhoriaChoice): CategorySection<T>[] {
  return ofCategory(games, cat, query).map(({ category, list }) => {
    const part = (id: Sub | "", pick: (g: T) => boolean): SubSection<T> => ({
      id,
      name: id ? SUBS[id].name : "",
      line: id ? subLine(id, phoria) : "",
      games: byDifficulty(list.filter(pick)),
    });
    const subs = category.id === "fusion" ? SUB_ORDER[phoria].map((s) => part(s, (g) => (g.side ?? "mixed") === s)) : [part("", () => true)];
    return { id: category.id, name: category.name, line: category.line, subs: subs.filter((s) => s.games.length > 0) };
  });
}

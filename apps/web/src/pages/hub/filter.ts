import { CATEGORIES, type GameDef } from "@/games/types";

/** 类别的筛选项：全部，加上三个类别 */
export type Filter = "all" | GameDef["category"];

/** 筛选和搜索用得到的一个游戏的几项文字 */
export type Card = Pick<GameDef, "category" | "name" | "en" | "blurb">;

/** 搜一个游戏时会用到的文字：名字、英文名、一句话说明 */
export const searchText = (def: Card): string => `${def.name} ${def.en} ${def.blurb}`.toLowerCase();

/** 这张卡片在当前的类别和关键词下显不显示 */
export function matches(def: Card, cat: Filter, query: string): boolean {
  if (cat !== "all" && def.category !== cat) return false;
  const q = query.trim().toLowerCase();
  return !q || searchText(def).includes(q);
}

/** 大厅上要显示的几类，顺序照三个类别的顺序。每类里只有这一类自己的游戏，再按选中的类别和关键词筛一遍；
 *  一类都没有的不返回（选了某一类时另外两类就是空的） */
export function group<T extends Card>(games: ReadonlyArray<T>, cat: Filter, query: string): Array<{ id: GameDef["category"]; name: string; line: string; games: T[] }> {
  return CATEGORIES.flatMap((c) => {
    const list = games.filter((g) => g.category === c.id && matches(g, cat, query));
    return list.length ? [{ id: c.id, name: c.name, line: c.line, games: list }] : [];
  });
}

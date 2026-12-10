// 游戏页是手写 DOM，类名写在 styles/ 下的样式表里；其余页面用的是 Tailwind 的工具类。
// 两边重名时——比如以前的旧大厅有 .grid 和工具类 grid——别的页面会悄悄走样，类型检查和构建都发现不了，
// 所以这里对一遍：凡是和工具类重名的游戏类名，用到它的选择器必须挂在 .game-root 下。
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const here = import.meta.dirname;
const sheets = readdirSync(here)
  .filter((name) => name.endsWith(".css"))
  .map((name) => join(here, name));

/** 样式表里用到的类名（注释不算）。连着写的也算，比如 .btn.small 里的 small */
function classNames(css: string): Set<string> {
  return new Set([...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]!));
}

/** 这些类名里，哪些 Tailwind 会当成工具类生成规则 */
async function utilitiesAmong(names: string[]): Promise<Set<string>> {
  const require = createRequire(join(here, "..", "..", "package.json"));
  const entry = require.resolve("tailwindcss/index.css");
  const compiled = await compile('@import "tailwindcss";', {
    base: dirname(entry),
    loadStylesheet: async (id, base) => {
      const file = id === "tailwindcss" ? entry : id.startsWith(".") ? join(base, id) : require.resolve(id);
      return { path: file, base: dirname(file), content: readFileSync(file, "utf8") };
    },
  });
  const css = compiled.build(names);
  return new Set(names.filter((name) => new RegExp(`\\.${name}(?![\\w-])[^{}]*\\{`).test(css)));
}

/** 一行选择器里用到了这个类名，而它前面没有 .game-root（选择器一行写一个） */
function unscopedHere(line: string, name: string): boolean {
  const used = new RegExp(`\\.${name}(?![\\w-])`).exec(line);
  return !!used && !line.slice(0, used.index).includes(".game-root");
}

/** 和工具类重名、又没挂在 .game-root 下的地方 */
function unscopedLines(clashes: Set<string>): string[] {
  const found: string[] = [];
  for (const file of sheets) {
    // 注释去掉，但留着换行，行号才对得上
    const lines = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).split("\n");
    lines.forEach((text, i) => {
      for (const name of clashes) {
        if (unscopedHere(text, name)) found.push(`${file.split(/[\\/]/).pop()}:${i + 1}  .${name}`);
      }
    });
  }
  return found;
}

describe("游戏页的类名和 Tailwind 工具类", () => {
  it("和工具类重名的，只挂在 .game-root 下", async () => {
    const names = classNames(sheets.map((file) => readFileSync(file, "utf8")).join("\n"));
    expect(names.has("game-root")).toBe(true);
    expect(names.has("range")).toBe(true);
    expect(unscopedLines(await utilitiesAmong([...names]))).toEqual([]);
  });

  it("认得出重名的写法", async () => {
    const utilities = await utilitiesAmong(["grid", "btn", "game-root"]);
    expect(utilities.has("grid")).toBe(true);
    expect(utilities.has("btn")).toBe(false);

    // 注释里的不算，连着写的算，小数不算
    expect(classNames('/* .commented-out {} */ top: 0.5rem; .btn.small {} input[type="range"].range {}')).toEqual(new Set(["btn", "small", "range"]));

    expect(unscopedHere(".btn.grid {", "grid")).toBe(true);
    expect(unscopedHere(".game-root .btn.grid {", "grid")).toBe(false);
    expect(unscopedHere(".grid-cols-2 {", "grid")).toBe(false);
  });
});

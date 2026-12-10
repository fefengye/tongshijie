// 旧样式的类名只在 .legacy-root 下生效，Vue 页面（框架组件）用的是 Tailwind 的工具类。
// 两边重名时——比如旧大厅的 .grid 和工具类 grid——框架组件会悄悄走样，类型检查和构建都发现不了，
// 所以这里对一遍：凡是和工具类重名的旧类名，用到它的选择器必须挂在 .legacy-root 下。
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const here = import.meta.dirname;
const legacySheets = readdirSync(here)
  .filter((name) => name.endsWith(".css"))
  .map((name) => join(here, name));

/** 旧样式表里定义过的类名（注释不算） */
function legacyClassNames(): Set<string> {
  const names = new Set<string>();
  for (const file of legacySheets) {
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/(?<![\w\\-])\.([a-zA-Z_][\w-]*)/g)) names.add(m[1]!);
  }
  return names;
}

/** 这几个类名里，哪些 Tailwind 会当成工具类生成规则 */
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

describe("旧样式和 Tailwind 工具类", () => {
  it("和工具类重名的旧类名，只挂在 .legacy-root 下", async () => {
    const names = legacyClassNames();
    // 先确认这套检测是灵的：grid 一定是工具类。（以前旧大厅的 .grid 就是靠它查出来的；大厅迁走以后旧类名里不一定还有重名的）
    expect((await utilitiesAmong(["grid"])).has("grid")).toBe(true);
    const clashes = await utilitiesAmong([...names]);

    const unscoped: string[] = [];
    for (const file of legacySheets) {
      const lines = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).split("\n");
      lines.forEach((text, i) => {
        for (const name of clashes) {
          const used = new RegExp(`(?<![\\w\\-])\\.${name}(?![\\w-])`).exec(text);
          // 同一行里前面有 .legacy-root 就算挂上了（选择器一行写一个）
          if (used && !text.slice(0, used.index).includes(".legacy-root")) unscoped.push(`${file.split(/[\\/]/).pop()}:${i + 1}  .${name}`);
        }
      });
    }
    expect(unscoped).toEqual([]);
  });
});

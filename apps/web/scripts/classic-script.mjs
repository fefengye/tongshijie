// 构建产物是一个自包含的传统脚本（样式也在里面）。
// 把 index.html 里的 module 标记去掉，这样 dist/index.html 双击就能打开，不需要起服务器。
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../dist/index.html", import.meta.url);
const html = readFileSync(file, "utf8");
const out = html.replace(/<script type="module" crossorigin src=/g, '<script defer src=');
if (out === html) throw new Error("没找到 module 脚本标签：构建输出格式可能变了，检查 vite.config.ts");
writeFileSync(file, out);
console.log("dist/index.html 已改为传统脚本，可直接双击打开");

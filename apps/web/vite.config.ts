import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// 版本号跟着 package.json 走，写进每条训练记录里
const version: string = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

export default defineConfig({
  // 用相对路径引用资源，部署在域名根目录或子目录下都能用
  base: "./",
  plugins: [tailwindcss(), vue()],
  // Vue 代码用 @/ 引用 src 下的模块
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  define: { "import.meta.env.APP_VERSION": JSON.stringify(version) },
  server: {
    // 开发时页面由 Vite 提供，接口转给服务端（pnpm dev 会把两个都起来）
    proxy: { "/api": { target: "http://127.0.0.1:3000" } },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});

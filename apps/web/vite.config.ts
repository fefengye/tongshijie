import { defineConfig } from "vitest/config";

export default defineConfig({
  // 相对路径引用资源，dist/ 放到任何目录（或直接双击打开）都能用
  base: "./",
  build: {
    // 单个自包含的传统脚本：scripts/classic-script.mjs 会把 HTML 里的 module 标记去掉
    modulePreload: false,
    rollupOptions: {
      output: { format: "iife" },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});

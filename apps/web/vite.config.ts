import { defineConfig } from "vitest/config";

export default defineConfig({
  // 用相对路径引用资源，部署在域名根目录或子目录下都能用
  base: "./",
  server: {
    // 开发时页面由 Vite 提供，接口转给服务端（pnpm dev 会把两个都起来）
    proxy: { "/api": { target: "http://127.0.0.1:3000" } },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});

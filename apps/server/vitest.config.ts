import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globalSetup: "./test/setup.ts",
    // 每个测试文件都会清空测试库，所以不能并行
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

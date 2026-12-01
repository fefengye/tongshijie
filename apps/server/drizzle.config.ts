import { defineConfig } from "drizzle-kit";

// 只用来生成和查看迁移（pnpm --filter @eye/server db:generate）。
// 迁移本身由服务启动时自动应用，不需要在这里配连接串。
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
});

# 眼睛练习

三级视功能（同时视 / 双眼融合 / 立体视）自助训练网站。靠红蓝眼镜做分眼呈现。
pnpm 单仓：`apps/web`（Vite + TypeScript + Canvas 页面，无 UI 框架，样式用 Tailwind CSS v4）、`apps/server`（Node + Hono 接口，
PostgreSQL + Drizzle）、`packages/shared`（前后端共用的类型和校验规则）。

常用命令：`pnpm dev`（开发，同时起页面和接口）、`pnpm test`（单元测试与接口测试，需要本机 PostgreSQL 在运行）、
`pnpm run check`（类型检查）、`pnpm build`（构建页面到 `apps/web/dist/`）、`pnpm start`（生产方式，一个进程托管页面和接口）。

安全关键约定：分眼颜色映射和视差正负号（集合 / 散开方向）定义在 `apps/web/src/core/optics.ts` 与
`apps/web/src/core/anaglyph.ts`。符号写反会让用户朝相反方向训练，改动这两个模块必须同步更新对应的单元测试。

前端样式约定（见 `docs/adr/0009`）：

- 设计变量只在 `apps/web/src/styles.css` 的 `@theme` 里定义。页面和组件的样式写在 `apps/web/src/styles/` 下，
  用 `@apply` 组合成有含义的类名（`btn primary`、`panel`、`tile`）；标记里不直接堆工具类，不写任意值。
- 字号只用 16 的倍数档，全站最小 16；间距以 8px 为基准。
- 配色按 60-30-10：蓝是唯一的主色，红、青只给站标和红蓝预览图。游戏页把变量换成深色的一套，训练画面永远是纯黑。

服务端约定：

- 接口的入参和返回值类型由服务端的链式路由定义推出（`apps/server/src/app.ts`），前端据此调用。
  路由必须用链式写法；处理器只返回成功的响应，拒绝请求一律抛 `ApiError`。
- 服务端源码由 Node 直接运行，只能用可擦除的 TypeScript 语法（不用 enum、参数属性、namespace）。
- 清空数据库的代码只能作用于名字以 `_test` 结尾的库。
- 计划的步骤、每日目标、练习日改动时要记一个从今天起生效的版本（`plan_revisions`）；`plan_days` 里已记录的完成情况只增不减，不要按当前规则重算历史。
- 术语见 `GLOSSARY.md`，架构决策见 `docs/adr/`；与已有决策冲突时要明确指出。

## Agent skills

### Issue tracker

Issues and specs are tracked as GitHub issues in this repo, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

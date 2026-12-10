# 眼睛练习

三级视功能（同时视 / 双眼融合 / 立体视）自助训练网站。靠红蓝眼镜做分眼呈现。
pnpm 单仓：`apps/web`（Vite + Vue 3 + TypeScript + Canvas 页面，UI 组件用 shadcn-vue，样式用 Tailwind CSS v4）、
`apps/server`（Node + Hono 接口，PostgreSQL + Drizzle）、`packages/shared`（前后端共用的类型和校验规则）。

常用命令：`pnpm dev`（开发，同时起页面和接口）、`pnpm test`（单元测试与接口测试，需要本机 PostgreSQL 在运行）、
`pnpm run check`（类型检查）、`pnpm build`（构建页面到 `apps/web/dist/`）、`pnpm start`（生产方式，一个进程托管页面和接口）。

安全关键约定：分眼颜色映射和视差正负号（集合 / 散开方向）定义在 `apps/web/src/core/optics.ts` 与
`apps/web/src/core/anaglyph.ts`。符号写反会让用户朝相反方向训练，改动这两个模块必须同步更新对应的单元测试。

前端约定（见 `docs/adr/0009`、`docs/adr/0010`、`docs/adr/0011`）：

- 页面都是 Vue 3，写在 `apps/web/src/pages/`，组件用 `apps/web/src/components/ui` 里的 shadcn-vue；加组件、改组件按 shadcn-vue 的 skill 来。
  每一页在 `app/router.ts` 里用 `page()` 挂上去（按页拆包，进到那一页才取）。
  根地址 `#/` 按登录状态分流（登录了是大厅，没登录是首页），写在 `app/RootPage.vue` 里。
- 游戏本身是纯 TypeScript + Canvas，手写 DOM，在 `apps/web/src/games/`，不迁到 Vue：`pages/play/PlayPage.vue` 只负责把它挂上去，
  地址一变（换游戏、换步骤）就重建一场。连不上服务器时的重试页不走路由，是 `pages/OfflinePage.vue`，由 `main.ts` 挂上。
- 版式照 `docs/adr/0011`：顶部导航（`components/AppHeader.vue`）加 1440 宽的版面，页脚用 `AppFooter.vue`。
  一组输入框的操作用弹窗，回不了头的操作用确认框，结果用浮动提示，按钮忙时禁用（`composables/useAction.ts`）；
  不要用浏览器自带的提示框。
- Vue 页面直接在模板里写工具类和语义色（`bg-card`、`text-muted-foreground`），不写任意值，不新增组件类。
  设计变量只在 `apps/web/src/styles.css` 里定义，挂在 `<body class="ui">` 上，用 Tailwind 的标准刻度。
  游戏页的类名写在 `styles/game.css`，挂在 `.game-root` 下（在那里换回原来的刻度），用 `@apply` 写；
  不能和工具类重名（`styles/gameScope.test.ts`）。
- 字号只用 16 的倍数档，全站最小 16；间距以 8px 为基准；按钮和控件高 40。
- 配色按 60-30-10：蓝是唯一的主色，红、青只给站标和红蓝预览图。游戏页把变量换成深色的一套，训练画面永远是纯黑。
- 眼镜设置在本机存有一份镜像，训练渲染时同步读它。改设置只写自己改的那一项（`saveGlassesLocally`、`saveDeviceLocally`），
  不要拿手里的一份旧值整个写回去，那会把别处刚改的盖掉。
- `apps/web` 的类型检查和构建用 vue-tsc，所以它的 TypeScript 是 6.x（vue-tsc 还不支持 7）；服务端和 shared 是 7。
  模板里的表达式、类名、传给组件的参数有些是类型检查管不到的，改完要在浏览器里看。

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

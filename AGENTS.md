# 眼睛练习

三级视功能（同时视 / 双眼融合 / 立体视）自助训练网站。靠红蓝眼镜做分眼呈现，
Vite + TypeScript + Canvas，无 UI 框架、无运行时依赖。

常用命令：`pnpm dev`（开发）、`pnpm test`（单元测试）、`pnpm run check`（类型检查）、`pnpm build`（构建到 `apps/web/dist/`）。

安全关键约定：分眼颜色映射和视差正负号（集合 / 散开方向）定义在 `apps/web/src/core/optics.ts` 与
`apps/web/src/core/anaglyph.ts`。符号写反会让用户朝相反方向训练，改动这两个模块必须同步更新对应的单元测试。

## Agent skills

### Issue tracker

Issues and specs are tracked as GitHub issues in this repo, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

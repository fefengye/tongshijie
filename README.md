# 眼睛练习 · 三级视训练

在家做的三级视功能自助训练：**同时视 → 双眼融合 → 立体视**。戴一副红蓝（或红绿）眼镜，
两只眼各看一种颜色，画面按眼分开呈现。外隐斜和内隐斜都能练：注册时选自己是哪一种，
训练提示、使用指南里的重点和新账号自带的计划都跟着走。

> 本站是视觉训练的辅助工具，不能替代眼科或视光医师的诊断和治疗。训练中出现持续复视、
> 头痛或恶心，请停练并就诊。

## 开始用

需要 Node 24 以上、pnpm，以及一个 PostgreSQL 数据库（14 以上）。

```sql
-- 1. 在 PostgreSQL 里用超级用户建一个账号和两个库
CREATE ROLE eye_exercise LOGIN PASSWORD '换一个密码';
CREATE DATABASE eye_exercise OWNER eye_exercise;
CREATE DATABASE eye_exercise_test OWNER eye_exercise;
```

两个库都必须归 `eye_exercise` 所有，否则服务启动时没有建表的权限。库已经建了但所有者不对的话，用超级用户执行
`ALTER DATABASE eye_exercise OWNER TO eye_exercise;`（测试库同理）。

```bash
# 2. 在仓库根目录新建 .env.local（不进 git），写两行连接串
DATABASE_URL=postgres://eye_exercise:密码@127.0.0.1:5432/eye_exercise
TEST_DATABASE_URL=postgres://eye_exercise:密码@127.0.0.1:5432/eye_exercise_test

# 3. 安装并启动
pnpm install
pnpm dev        # 页面在 http://localhost:5173 ，接口在 3000 端口
```

首次使用要先注册账号。目前是邀请制，管理员先生成一个邀请码：

```bash
pnpm invite create [可用次数] [有效天数]   # 邀请码：ABCDE-FGHJK
pnpm invite list                          # 查看全部邀请码和使用情况
pnpm invite revoke <邀请码>                # 作废
```

打开页面，点「注册」，填邮箱、密码和邀请码，顺手选一下自己是外隐斜还是内隐斜（不确定可以先不选，
以后在「我的 → 基本资料」里补上）。要改成开放注册，在 `.env.local` 里设
`REGISTRATION_MODE=open` 后重启。

忘记密码由管理员重置，重置后该账号的所有设备都要重新登录：

```bash
pnpm reset-password <邮箱>              # 生成一个临时密码并打印出来
pnpm reset-password <邮箱> <新密码>      # 指定新密码
```

注册之后先做准备（约 1 分钟），在「我的」里：确认红色镜片戴在哪只眼前（跟账号走，换设备不用重调）、
量一下观看距离、用尺子校准屏幕尺寸（这两项跟设备走，换一台电脑或平板要重调）。
之后在大厅点「开始今日训练」，按自带的日常流程走一遍约 10 分钟。
旧版本留在浏览器里的训练记录，第一次登录时会问一次要不要导入账号。

## 游戏

| 分类 | 游戏 | 练什么 |
| --- | --- | --- |
| 同时视 | 轨迹追踪 | 几条线在两眼之间交替出现，必须两眼接力才能追到终点 |
| 同时视 | 老虎进笼 | 经典同时视图：先找出放松时的位置，再练把老虎保持在笼子正中 |
| 同时视 | 瞄准射击 | 靶环和靶心分给两眼，圈心套在一起的才是真目标 |
| 双眼融合 | 集合保持 / 手动集合 | 猫脸的两部分分给两眼，向内对眼合成一张；保持或自己加大分离量 |
| 双眼融合 | 散开保持 / 手动散开 | 小狗的两部分分给两眼，放松看远合成一只 |
| 双眼融合 | 拉近推远 | 先测清晰单视范围（模糊点），再在范围内练平滑融像 |
| 立体视 | 挑出近球 | 四个球里找出浮在最前面的 |
| 立体视 | 点阵藏形 | 随机点立体图里藏着一个 E，判断开口方向 |
| 立体视 | 圆环远近 | 判断圆环在方框前面还是后面 |

同时视和立体视游戏可以加「集合负荷」：在向内集合的状态下完成，更贴近日常用眼。内隐斜账号不加。

## 计划

每个账号按隐斜类型自带一份日常流程（外隐斜日常流程、内隐斜日常流程，或者两边都练的基础流程），可以在「计划」页改成自己的安排：

- **步骤**：从游戏里挑几项排好顺序，同一个游戏可以出现多次；支持的游戏可以预设集合负荷。
- **每日目标**和**练习日**：每天完成几遍、每周练哪几天，其余是休息日。
- **总目标**（可选）：累计完成多少遍后自动结束。

从计划入口（大厅的今日卡片、结算页的「下一项」）练的那一场才算计划内；从大厅的游戏卡片直接玩算自由练习，
不计入进度。提前结束的一场会记录下来，但不算完成这一步。一天里每一步都完成了同样多的次数，算完成一遍。

改了计划只影响之后，过去的日子按当时的安排显示。可以随时暂停、恢复或结束；结束后开的新计划序号加一，
也就是「第几阶段」。「计划」页的日历一圈一天：蓝色是练完的，半圈是部分完成，虚线圈是没练，浅色的是休息日。

## 开发

pnpm 单仓，三个包：`apps/web`（Vite + Vue 3 + TypeScript + Canvas 训练画面，UI 组件用 shadcn-vue，样式用 Tailwind CSS v4）、
`apps/server`（Node + Hono 接口 + PostgreSQL）、`packages/shared`（前后端共用的类型和校验规则）。

```bash
pnpm dev          # 同时起页面（5173）和接口（3000），页面把 /api 转给接口
pnpm run check    # 类型检查
pnpm test         # 单元测试和接口测试。需要本机 PostgreSQL 在运行，测试库名必须以 _test 结尾
pnpm build        # 构建页面到 apps/web/dist/
pnpm start        # 生产方式：一个进程同时托管页面和接口，默认 http://localhost:3000
pnpm backup       # 用 pg_dump 把正式库导出成 SQL 文件，默认写到 backups/（不进 git）
```

`pnpm backup` 需要能找到 `pg_dump`：在 PATH 里，或者用环境变量 `PG_DUMP` 指定它的完整路径。
恢复时用 `psql` 执行导出的文件。

服务端源码由 Node 直接运行，不编译。改了表结构（`apps/server/src/db/schema.ts`）后运行
`pnpm --filter @eye/server db:generate` 生成迁移，服务下次启动时自动应用。

目录：

```
apps/web/src/core/       与界面无关的核心：光学换算、分眼渲染、设置、记录上报与补传、汇总、计划、接口客户端、登录状态、加油的节奏、音效与语音
apps/web/src/games/      游戏本身（手写 DOM + Canvas，不经过 Vue）：外壳（画布循环、浮层、输入）、训练时加油形象的界面、各个游戏，以及游戏给卡片和首页画的预览图
apps/web/src/app/        Vue 外壳：路由、登录守卫；根地址按登录状态分流（登录了是大厅，没登录是首页）
apps/web/src/pages/      全部页面：「首页」「大厅」「登录」「注册」「我的」「训练记录」「使用指南」「计划」，游戏页（把 games/ 里的一场挂上来），连不上服务器时的重试页
apps/web/src/components/   自己的组件：顶栏、页脚、吉祥物、游戏卡片、首屏的演示图、一行式的设置项；ui/ 下面是 shadcn-vue 的组件，归本项目所有
apps/web/src/composables/  页面共用的一段逻辑：当前的登录人、训练的汇总、进行中的计划、今天在计划上该练什么、忙的状态和出错提示
apps/web/src/styles.css  样式入口：设计变量（@theme）和基础样式；游戏页自己的样式在 styles/game.css（挂在 .game-root 下）
apps/server/src/         接口、认证、训练记录、计划、数据库表结构与迁移、命令行脚本
packages/shared/src/     前后端共用的类型和表单校验
docs/adr/                架构决策记录
docs/voice.md            台词语音的占位说明和替换办法
GLOSSARY.md              术语表
```

### 配置

环境变量，或写在仓库根目录的 `.env.local`（不进 git）：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 必填 | 正式库 |
| `TEST_DATABASE_URL` | 跑测试时必填 | 测试库，名字必须以 `_test` 结尾 |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | 接口端口和监听地址。默认监听所有网卡：`pnpm start` 起的服务可以用 `http://你的IP:3000` 从局域网访问 |
| `REGISTRATION_MODE` | `invite` | `invite` 凭邀请码注册，`open` 开放注册 |
| `COOKIE_SECURE` | `false` | 走 HTTPS 时设为 `true` |
| `SESSION_DAYS` | `30` | 登录有效期（天），访问时自动续期 |

分眼颜色映射和视差正负号定义在 `apps/web/src/core/optics.ts` 与 `apps/web/src/core/anaglyph.ts`，
符号写反会让用户朝相反方向训练，改动时必须同步更新单元测试。

## 数据

账号、资料、眼镜设置、登录信息、训练计划和全部训练记录保存在服务器上的 PostgreSQL 里，只有登录了这个账号才能查看。

- 每场训练结束时上报。断网时先存在浏览器里，联网后自动补传。
- 观看距离和尺子校准只保存在当前设备的浏览器里，不跟账号走。
- 在「我的 › 数据」里可以导出一个 JSON 文件，里面有账号资料、眼镜设置、训练计划和全部训练记录。
- 管理员用 `pnpm backup` 备份整个数据库。

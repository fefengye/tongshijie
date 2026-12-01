// 生成、查看、作废邀请码。
//   pnpm invite create [可用次数] [有效天数]   默认只能用 1 次、不过期
//   pnpm invite list
//   pnpm invite revoke <邀请码>
import { createInvite, listInvites, revokeInvite } from "../services/invites.ts";
import { done, openDb } from "./util.ts";

function usage(): void {
  console.log(`用法：
  pnpm invite create [可用次数] [有效天数]   生成邀请码，默认只能用 1 次、不过期
  pnpm invite list                           列出全部邀请码
  pnpm invite revoke <邀请码>                 作废一个邀请码`);
}

const [cmd = "help", ...rest] = process.argv.slice(2);
const count = (i: number, fallback: number): number => {
  const n = Number(rest[i]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const { db, pool } = openDb();
try {
  switch (cmd) {
    case "create": {
      console.log(`邀请码：${await createInvite(db, { maxUses: count(0, 1), days: count(1, 0) })}`);
      break;
    }
    case "list": {
      const rows = await listInvites(db);
      if (!rows.length) console.log("还没有邀请码");
      else {
        console.table(
          Object.fromEntries(
            rows.map((r) => [
              r.code,
              {
                已用: `${r.usedCount}/${r.maxUses}`,
                过期时间: r.expiresAt ? r.expiresAt.toLocaleString("zh-CN") : "不过期",
                状态: r.revokedAt ? "已作废" : r.usedCount >= r.maxUses ? "已用完" : "可用",
                使用者: r.usedBy.join(", "),
              },
            ]),
          ),
        );
      }
      break;
    }
    case "revoke": {
      if (!rest[0]) usage();
      else console.log((await revokeInvite(db, rest[0])) ? "已作废" : "没有找到这个邀请码");
      break;
    }
    default:
      usage();
  }
} finally {
  done(pool);
}

// 忘记密码时由管理员重置。重置后该账号的所有设备都会下线。
//   pnpm reset-password <邮箱> [新密码]
// 不给新密码就生成一个临时密码并打印出来。
import { randomInt } from "node:crypto";
import { passwordSchema } from "@eye/shared";
import { resetPassword } from "../services/account.ts";
import { done, openDb } from "./util.ts";

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomPassword = () => Array.from({ length: 14 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

const [email, given] = process.argv.slice(2);
if (!email) {
  console.log("用法：pnpm reset-password <邮箱> [新密码]");
  process.exit(1);
}

const password = given ?? randomPassword();
const check = passwordSchema.safeParse(password);
if (!check.success) {
  console.error(`新密码不合规：${check.error.issues.map((i) => i.message).join("；")}`);
  process.exit(1);
}

const { db, pool } = openDb();
try {
  const user = await resetPassword(db, email, password);
  if (!user) {
    console.error(`没有找到邮箱 ${email.trim().toLowerCase()} 对应的账号`);
    process.exit(1);
  }
  console.log(`已重置 ${user.email} 的密码，该账号的所有设备已下线。`);
  if (!given) console.log(`临时密码：${password}\n请尽快登录并修改。`);
} finally {
  done(pool);
}

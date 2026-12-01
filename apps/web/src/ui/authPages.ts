import { loginSchema, registerSchema } from "@eye/shared";
import { afterSignIn, authOptions, login, register } from "../core/auth";
import { navigate } from "../core/router";
import { h } from "./dom";
import { footer } from "./layout";
import { offlineCard } from "./offline";
import { authCard, note, submitForm, textField, validateForm, type Fields } from "./parts";

/** 登录后要去的页面：只认站内的相对路径，防止被带去别的网站 */
export function safeNext(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? `#${raw}` : "#/";
}

export function renderLogin(root: HTMLElement, query: URLSearchParams): void {
  const next = safeNext(query.get("next"));
  const email = textField({ name: "email", label: "邮箱", type: "email", autoComplete: "email" });
  const password = textField({ name: "password", label: "密码", type: "password", autoComplete: "current-password" });
  const fields: Fields = { email, password };
  const status = note();
  status.el.classList.add("form-error-top");
  const btn = h("button", { class: "btn primary lg block", type: "submit" }, "登录");

  const form = h(
    "form",
    {
      class: "form",
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const input = validateForm(loginSchema, fields);
        if (input) {
          void submitForm(btn, fields, status, async () => {
            await login(input);
            await afterSignIn();
            navigate(next);
          });
        }
      },
    },
    email.wrap,
    password.wrap,
    status.el,
    btn,
  );

  root.append(
    authCard("登录", "登录后开始训练。", form, h("p", { class: "auth-alt" }, "还没有账号？", h("a", { href: "#/register" }, "注册"))),
    footer(),
  );
  document.title = "登录 · 眼睛练习";
}

export async function renderRegister(root: HTMLElement, query: URLSearchParams, stale: () => boolean): Promise<void> {
  const load = () => void renderRegister(root, query, stale);
  let options: { registration: "invite" | "open" };
  try {
    options = await authOptions();
  } catch {
    if (!stale()) root.replaceChildren(offlineCard(load));
    return;
  }
  if (stale()) return;

  // 邀请码制下才显示邀请码这一栏
  const inviteOnly = options.registration === "invite";
  const nextParam = query.get("next");
  const email = textField({ name: "email", label: "邮箱", type: "email", autoComplete: "email" });
  const password = textField({ name: "password", label: "密码", type: "password", autoComplete: "new-password", hint: "至少 8 位。" });
  const inviteCode = inviteOnly
    ? textField({
        name: "inviteCode",
        label: "邀请码",
        autoComplete: "off",
        placeholder: "例如 ABCDE-FGHJK",
        hint: "目前仅限邀请注册，请向站长索要邀请码。不区分大小写。",
      })
    : null;
  const fields: Fields = inviteCode ? { email, password, inviteCode } : { email, password };
  const status = note();
  status.el.classList.add("form-error-top");
  const btn = h("button", { class: "btn primary lg block", type: "submit" }, "注册");

  const form = h(
    "form",
    {
      class: "form",
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const input = validateForm(registerSchema, fields);
        if (!input) return;
        if (inviteOnly && !input.inviteCode) {
          inviteCode?.show("请输入邀请码");
          return;
        }
        void submitForm(btn, fields, status, async () => {
          await register(input);
          await afterSignIn();
          navigate(safeNext(nextParam));
        });
      },
    },
    email.wrap,
    password.wrap,
    inviteCode?.wrap,
    status.el,
    btn,
  );

  const loginHref = nextParam ? `#/login?next=${encodeURIComponent(nextParam)}` : "#/login";
  root.replaceChildren(
    authCard("注册", "一个账号对应一位训练者。", form, h("p", { class: "auth-alt" }, "已有账号？", h("a", { href: loginHref }, "登录"))),
    footer(),
  );
  document.title = "注册 · 眼睛练习";
}

import { changePasswordSchema, NICKNAME_MAX, type Eye } from "@eye/shared";
import { changePassword, logout, me, revokeOthers, updateProfile } from "../core/auth";
import { h } from "./dom";
import { footer, header } from "./layout";
import { act, field, note, reportError, segmented, section, textField, validateForm, type Fields } from "./parts";

/** 一小块带标题的表单或操作 */
function block(title: string, ...body: Array<Node | null>): HTMLElement {
  return h("div", { class: "form-block" }, h("h3", { class: "form-title" }, title), ...body);
}

/** 左边说明、右边按钮的一行 */
function actionRow(text: string, button: HTMLElement): HTMLElement {
  return h("div", { class: "action-row" }, h("p", { class: "action-text" }, text), button);
}

/** 按钮动作出错时没有需要标注的输入框 */
const NO_FIELDS: Fields = {};

export function renderAccount(root: HTMLElement): void {
  const m = me();
  if (!m) return;
  const created = new Date(m.user.createdAt);
  const createdText = `${created.getFullYear()} 年 ${created.getMonth() + 1} 月 ${created.getDate()} 日`;

  // ---- 01 账号与安全：修改密码 ----
  const pwd = {
    currentPassword: textField({ name: "currentPassword", label: "当前密码", type: "password", autoComplete: "current-password" }),
    newPassword: textField({ name: "newPassword", label: "新密码", type: "password", autoComplete: "new-password", hint: "至少 8 位。" }),
    confirm: textField({ name: "confirm", label: "再输一次新密码", type: "password", autoComplete: "new-password" }),
  };
  const pwdNote = note();
  const pwdBtn = h("button", { class: "btn", type: "submit" }, "修改密码");
  const pwdForm = h(
    "form",
    {
      class: "form form-row",
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const input = validateForm(changePasswordSchema, pwd);
        if (!input) return;
        if (pwd.confirm.input.value !== input.newPassword) {
          pwd.confirm.show("两次输入的新密码不一样");
          return;
        }
        void act(pwdBtn, pwdNote, pwd, async () => {
          await changePassword(input);
          for (const f of Object.values(pwd)) f.input.value = "";
          return "密码已修改，其它设备已下线";
        });
      },
    },
    pwd.currentPassword.wrap,
    pwd.newPassword.wrap,
    pwd.confirm.wrap,
    pwdNote.el,
    h("div", { class: "form-actions" }, pwdBtn),
  );

  // ---- 01 账号与安全：其它设备、退出登录 ----
  const revokeNote = note();
  const revokeBtn = h(
    "button",
    {
      class: "btn",
      type: "button",
      onclick: () =>
        void act(revokeBtn, revokeNote, NO_FIELDS, async () => {
          const n = await revokeOthers();
          return n ? `已让 ${n} 台其它设备下线` : "没有其它设备在登录";
        }),
    },
    "退出其他设备",
  );
  const logoutNote = note();
  const logoutBtn = h(
    "button",
    {
      class: "btn danger",
      type: "button",
      onclick: () =>
        void act(logoutBtn, logoutNote, NO_FIELDS, async () => {
          // 先把地址换成登录页再登出：登出后路由会重新走一遍，就不会带着"登录后回到哪"的参数
          history.replaceState(null, "", "#/login");
          await logout();
        }),
    },
    "退出登录",
  );

  // ---- 02 基本资料 ----
  const nick = textField({ name: "nickname", label: "昵称", maxLength: NICKNAME_MAX, autoComplete: "off", placeholder: "不填也可以", value: m.user.nickname ?? "" });
  const nickNote = note();
  const nickBtn = h("button", { class: "btn", type: "submit" }, "保存");
  const nickForm = h(
    "form",
    {
      class: "form inline-form",
      novalidate: true,
      onsubmit: (e: Event) => {
        e.preventDefault();
        const nickname = nick.input.value.trim();
        if (nickname === (me()?.user.nickname ?? "")) return;
        void act(nickBtn, nickNote, { nickname: nick }, async () => {
          await updateProfile({ nickname: nickname || null });
          return "已保存";
        });
      },
    },
    nick.wrap,
    nickBtn,
    nickNote.el,
  );
  const eyeNote = note();
  const eyeSeg = segmented<Eye | null>(
    [
      [null, "不填"],
      ["left", "左眼"],
      ["right", "右眼"],
    ],
    m.user.nonDominantEye,
    (v) => void updateProfile({ nonDominantEye: v }).then(() => eyeNote.ok("已保存"), (err: unknown) => reportError(err, NO_FIELDS, eyeNote)),
  );

  root.append(
    h(
      "div",
      { class: "page narrow" },
      header("account"),
      h("h1", { class: "page-title" }, "我的"),
      h("p", { class: "page-lede" }, "账号、登录安全和基本资料。"),
      section(
        "01",
        "账号与安全",
        h("dl", { class: "info-rows" }, h("dt", null, "账号"), h("dd", null, m.user.email), h("dt", null, "注册时间"), h("dd", null, createdText)),
        block("修改密码", pwdForm),
        block(
          "其他设备",
          actionRow("让别的手机、平板或电脑上的登录全部失效，当前这台保持登录。", revokeBtn),
          revokeNote.el,
        ),
        logoutNote.el,
        h("div", { class: "reset-row" }, logoutBtn),
      ),
      section(
        "02",
        "基本资料",
        block("昵称", nickForm),
        field("非主视眼", eyeSeg, "只是资料，不影响任何训练逻辑。"),
        eyeNote.el,
      ),
      section(
        "03",
        "眼镜与屏幕",
        h(
          "a",
          { class: "link-card", href: "#/settings" },
          h("span", null, h("b", null, "眼镜、观看距离和屏幕尺寸"), h("small", null, "红色镜片戴在哪只眼前、镜片类型、两眼亮度，以及这台设备上的观看距离和尺子校准")),
          h("span", { class: "go" }, "去设置 →"),
        ),
      ),
      footer(),
    ),
  );
  document.title = "我的 · 眼睛练习";
}

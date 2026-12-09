import { changePasswordSchema, NICKNAME_MAX, type Eye } from "@eye/shared";
import { changePassword, logout, me, revokeOthers, updateProfile } from "../core/auth";
import { flash, takeFlash } from "../core/flash";
import { discardRejected, rejectedCount } from "../core/recorder";
import { ACCOUNT_TABS, navigate, type AccountTab } from "../core/router";
import { h } from "./dom";
import { footer, header } from "./layout";
import { act, field, note, reportError, segmented, section, textField, validateForm, type Fields } from "./parts";
import { deviceBody, glassesBody } from "./settingsSections";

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

/** 菜单上的名字，一项对应 core/router 的 ACCOUNT_TABS 里的一项 */
const TAB_TITLES: Record<AccountTab, string> = {
  security: "账号与安全",
  profile: "基本资料",
  glasses: "眼镜校准",
  device: "本机设置",
  data: "数据",
};

export function renderAccount(root: HTMLElement, tab: AccountTab): void {
  const m = me();
  if (!m) return;
  const created = new Date(m.user.createdAt);
  const createdText = `${created.getFullYear()} 年 ${created.getMonth() + 1} 月 ${created.getDate()} 日`;
  // 上一页留下的一句话提示
  const text = takeFlash();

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
      class: "form",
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

  // ---- 05 数据 ----
  const rejected = rejectedCount();
  const discardBtn = h(
    "button",
    {
      class: "btn small danger",
      type: "button",
      onclick: () => {
        if (!window.confirm(`确定丢弃这 ${rejected} 条服务器无法接收的记录吗？丢弃后找不回来。`)) return;
        discardRejected();
        flash("已丢弃");
        navigate("#/account/data");
      },
    },
    "丢弃这些记录",
  );

  // 五节都建好，一次只显示菜单选中的那一节
  const panels: Record<AccountTab, HTMLElement> = {
    security: section(
      "账号与安全",
      h("dl", { class: "info-rows" }, h("dt", null, "账号"), h("dd", null, m.user.email), h("dt", null, "注册时间"), h("dd", null, createdText)),
      block("修改密码", pwdForm),
      block("其他设备", actionRow("让别的手机、平板或电脑上的登录全部失效，当前这台保持登录。", revokeBtn), revokeNote.el),
      logoutNote.el,
      h("div", { class: "reset-row" }, logoutBtn),
    ),
    profile: section("基本资料", block("昵称", nickForm), field("非主视眼", eyeSeg, "只是资料，不影响任何训练逻辑。"), eyeNote.el),
    glasses: section("眼镜校准", ...glassesBody()),
    device: section(
      "本机设置",
      h("p", { class: "field-hint" }, "观看距离和屏幕尺寸跟这台设备有关，只保存在本机，不跟账号走。换一台电脑或平板要重新调。"),
      ...deviceBody(),
    ),
    data: section(
      "数据",
      h("p", { class: "field-hint" }, "训练记录保存在服务器上，只有登录了这个账号才能查看。可以随时导出一个 JSON 文件，里面有账号资料、眼镜设置和全部训练记录。"),
      rejected
        ? h("div", { class: "action-row" }, h("p", { class: "action-text" }, `有 ${rejected} 条记录服务器无法接收，留在这台设备的浏览器里。`), discardBtn)
        : null,
      h("div", { class: "reset-row" }, h("a", { class: "btn", href: "/api/export", download: "eye-exercise-export.json" }, "导出我的数据")),
    ),
  };

  let current = tab;
  // 菜单项是普通的链接：按了修饰键（比如新标签页打开）照常走链接，浏览器的前进后退会让页面重建。
  // 普通点击只记下新地址、换显示的那一节，页面不重建，填了一半的密码和昵称不会丢
  const links = ACCOUNT_TABS.map((key) =>
    h(
      "a",
      {
        class: "settings-link",
        href: `#/account/${key}`,
        onclick: (e: MouseEvent) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          if (key === current) return;
          history.pushState(null, "", `#/account/${key}`);
          show(key);
          window.scrollTo(0, 0);
        },
      },
      TAB_TITLES[key],
    ),
  );
  const show = (next: AccountTab) => {
    current = next;
    ACCOUNT_TABS.forEach((key, i) => {
      panels[key].hidden = key !== next;
      links[i].classList.toggle("active", key === next);
      if (key === next) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    });
  };
  show(tab);

  root.append(
    header("account"),
    h(
      "div",
      { class: "page narrow" },
      h("h1", { class: "page-title" }, "我的"),
      h("p", { class: "page-lede" }, "账号、登录安全、基本资料，以及眼镜和这台设备的设置。"),
      text ? h("p", { class: "notice-banner ok" }, text) : null,
      h(
        "div",
        { class: "settings-layout" },
        h("nav", { class: "settings-menu", "aria-label": "我的" }, ...links),
        h("div", { class: "settings-panels" }, ...ACCOUNT_TABS.map((key) => panels[key])),
      ),
      footer(),
    ),
  );
  document.title = "我的 · 眼睛练习";
}

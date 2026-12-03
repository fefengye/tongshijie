import { fieldErrors, type FormSchema } from "@eye/shared";
import { ApiError, messageOf } from "../core/api";
import { h } from "./dom";
import { mascot } from "./mascot";

/** 一组互斥的按钮（单选）。set 用来在程序里改选中项（比如恢复默认值之后） */
export interface Segmented<T> extends HTMLElement {
  set(value: T | null): void;
}

/** initial 为 null 时一个都不选 */
export function segmented<T>(options: ReadonlyArray<readonly [T, string]>, initial: T | null, onPick: (v: T) => void): Segmented<T> {
  const buttons = options.map(([v, label]) =>
    h("button", {
      class: "seg",
      type: "button",
      role: "radio",
      onclick: () => {
        set(v);
        onPick(v);
      },
    }, label),
  );
  const set = (current: T | null) => {
    buttons.forEach((b, i) => {
      const on = options[i][0] === current;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
  };
  set(initial);
  return Object.assign(h("div", { class: "segmented", role: "radiogroup" }, ...buttons), { set });
}

/** 设置页里的一节：一个小标题，下面是若干表单或操作 */
export function section(title: string, ...body: Array<Node | null | false | undefined>): HTMLElement {
  return h(
    "section",
    { class: "settings-section" },
    h("header", { class: "settings-head" }, h("h2", null, title)),
    ...body.filter((b): b is Node => !!b),
  );
}

/** 一项设置：标题、控件、可选的说明。输入框用 label 包住控件，点标题就能聚焦 */
export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const caption = h("span", { class: "field-label" }, label);
  const note = hint ? h("p", { class: "field-hint" }, hint) : null;
  // 分段按钮组不能包在 label 里：label 只认第一个按钮，点标题文字会误触发它
  if (control.getAttribute("role") === "radiogroup") {
    control.setAttribute("aria-label", label);
    return h("div", { class: "field" }, caption, control, note);
  }
  return h("label", { class: "field" }, caption, control, note);
}

/** 带标签和错误提示的文本输入框 */
export interface TextField {
  /** 放进表单的那一块：标签、输入框、提示 */
  wrap: HTMLElement;
  input: HTMLInputElement;
  /** 在输入框下面显示一条错误；不传则清掉 */
  show: (message?: string) => void;
}

export function textField(opts: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  value?: string;
}): TextField {
  const input = h("input", {
    class: "input",
    type: opts.type ?? "text",
    name: opts.name,
    autocomplete: opts.autoComplete,
    placeholder: opts.placeholder,
    maxlength: opts.maxLength,
    value: opts.value,
  });
  const error = h("p", { class: "form-error" });
  return {
    input,
    wrap: h(
      "label",
      { class: "field" },
      h("span", { class: "field-label" }, opts.label),
      input,
      opts.hint ? h("p", { class: "field-hint" }, opts.hint) : null,
      error,
    ),
    show: (message?: string) => {
      error.textContent = message ?? "";
      input.classList.toggle("invalid", !!message);
    },
  };
}

export type Fields = Record<string, TextField>;

export function values(fields: Fields): Record<string, string> {
  return Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, f.input.value]));
}

export function clearErrors(fields: Fields): void {
  for (const f of Object.values(fields)) f.show();
}

/** 把 { 字段: 提示 } 显示到对应输入框下面。返回 true 表示每条提示都找到了对应的输入框 */
export function showFieldErrors(errors: Record<string, string>, fields: Fields): boolean {
  let allMapped = true;
  for (const [name, message] of Object.entries(errors)) {
    const f = fields[name];
    if (f) f.show(message);
    else allMapped = false;
  }
  return allMapped;
}

export interface Note {
  el: HTMLElement;
  ok: (text: string) => void;
  bad: (text: string) => void;
}

/** 一行结果提示：成功是绿色，失败是红色 */
export function note(): Note {
  const el = h("p", { class: "notice", role: "status" });
  const put = (text: string, bad: boolean) => {
    el.textContent = text;
    el.classList.toggle("bad", bad);
  };
  return { el, ok: (text) => put(text, false), bad: (text) => put(text, true) };
}

/** 表单或按钮出错时的统一处理：字段问题显示到输入框下面，其余的显示在提示行 */
export function reportError(err: unknown, fields: Fields, status: Note): void {
  clearErrors(fields);
  if (err instanceof ApiError && Object.keys(err.fields).length > 0 && showFieldErrors(err.fields, fields)) return;
  status.bad(messageOf(err));
}

/** 执行期间禁用按钮并把文字换成"请稍候"，结束后恢复 */
export async function withBusy<T>(btn: HTMLButtonElement, fn: () => Promise<T>): Promise<T> {
  const text = btn.textContent;
  btn.disabled = true;
  btn.textContent = "请稍候…";
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = text;
  }
}

/** 前端先查一遍必填和格式。没问题返回整理好的数据；有问题显示到输入框下面并返回 null */
export function validateForm<T>(schema: FormSchema<T>, fields: Fields): T | null {
  const parsed = schema.safeParse(values(fields));
  clearErrors(fields);
  if (parsed.success) return parsed.data;
  showFieldErrors(fieldErrors(parsed.error), fields);
  return null;
}

/** 提交表单：执行期间禁用按钮，出错时把原因显示到对应的输入框或提示行 */
export async function submitForm(btn: HTMLButtonElement, fields: Fields, status: Note, run: () => Promise<void>): Promise<void> {
  try {
    await withBusy(btn, run);
  } catch (err) {
    reportError(err, fields, status);
  }
}

/** 登录、注册这类居中显示的卡片：顶部左边是吉祥物，右边是站名和标题 */
export function authCard(title: string, lede: string, ...body: Array<Node | null>): HTMLElement {
  return h(
    "div",
    { class: "page auth-page" },
    h(
      "div",
      { class: "auth-card" },
      h(
        "div",
        { class: "auth-head" },
        mascot(96, "mascot-auth"),
        h(
          "div",
          null,
          h("div", { class: "auth-brand" }, h("span", { class: "brand-mark", "aria-hidden": "true" }), h("b", null, "眼睛练习")),
          h("h1", { class: "auth-title" }, title),
        ),
      ),
      h("p", { class: "page-lede" }, lede),
      ...body,
    ),
  );
}

/**
 * 执行一个会失败的按钮动作：忙时禁用按钮；成功时显示返回的文字，失败时在提示行说明原因。
 * 调用前应当已经通过前端校验；fields 是出错时要标注的输入框。返回是否成功。
 */
export async function act(btn: HTMLButtonElement, status: Note, fields: Fields, fn: () => Promise<string | void>): Promise<boolean> {
  try {
    const message = await withBusy(btn, fn);
    if (message) status.ok(message);
    return true;
  } catch (err) {
    reportError(err, fields, status);
    return false;
  }
}

export type Child = Node | string | number | null | undefined | false;

type Props = Record<string, unknown> & { class?: string; style?: Partial<CSSStyleDeclaration> };

/** 极简的 DOM 构造函数，代替模板字符串，避免手工拼 HTML 带来的注入问题 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = String(v);
      else if (k === "style") Object.assign(el.style, v);
      else if (k === "html") el.innerHTML = String(v);
      else if (k.startsWith("on") && typeof v === "function") {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      } else if (k === "value" || k === "checked" || k === "disabled") {
        Object.assign(el, { [k]: v });
      } else el.setAttribute(k, String(v));
    }
  }
  for (const c of children) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export function clear(el: HTMLElement): void {
  el.replaceChildren();
}

export function inputRange(cls: string, opts: { min: number; max: number; step: number; value: number; width?: string }): HTMLInputElement {
  const el = h("input", { class: cls, type: "range", min: opts.min, max: opts.max, step: opts.step, value: opts.value });
  if (opts.width) el.style.width = opts.width;
  return el;
}

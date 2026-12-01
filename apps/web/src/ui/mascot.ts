import { h } from "./dom";

/**
 * 吉祥物图片。文件在 apps/web/public/mascot/ 下，构建时原样拷贝。
 * 网站是深色背景，用带白边的贴纸版；只是装饰，读屏软件会跳过它。
 */
export function mascot(size: number, cls = ""): HTMLImageElement {
  return h("img", {
    class: `mascot${cls ? ` ${cls}` : ""}`,
    src: `${import.meta.env.BASE_URL}mascot/mascot-sticker.svg`,
    width: size,
    height: size,
    alt: "",
    "aria-hidden": "true",
  });
}

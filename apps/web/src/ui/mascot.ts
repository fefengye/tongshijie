import { h } from "./dom";

/** 吉祥物图片的地址。文件在 apps/web/public/mascot/ 下，构建时原样拷贝 */
export function mascotSrc(file: string): string {
  return `${import.meta.env.BASE_URL}mascot/${file}`;
}

/**
 * 吉祥物图片。
 * 浅色页面上默认用带白边的贴纸版；也可以指定别的姿势，比如首页结尾的「加油」。
 * 只是装饰，读屏软件会跳过它。
 */
export function mascot(size: number, cls = "", file = "mascot-sticker.svg"): HTMLImageElement {
  return h("img", {
    class: `mascot${cls ? ` ${cls}` : ""}`,
    src: mascotSrc(file),
    width: size,
    height: size,
    alt: "",
    "aria-hidden": "true",
  });
}

import { Anaglyph, eyeColor } from "../core/anaglyph";
import { eyeOffsets } from "../core/optics";
import { Rng } from "../core/rng";
import { loadSettings, type Settings } from "../core/settings";
import { cage, tiger } from "./draw";
import type { GameDef } from "./types";

/** 普通卡片的缩略图是竖版（宽 190、高 250），大卡片的是横幅大图（约 16:7） */
export const THUMB = { w: 190, h: 250 };
export const FEATURE = { w: 800, h: 350 };
/** 首屏演示图的分辨率。显示的大小由样式定 */
export const DEMO = { w: 620, h: 210 };

/**
 * 在一块已有的画布上建分眼渲染。按分辨率设好画布的宽高，显示尺寸交给样式表。
 * 两只眼各用什么颜色取自眼镜设置（哪只眼看红色、镜片的颜色、亮度），这里不自己定
 */
export function anaglyphOn(
  canvas: HTMLCanvasElement,
  w: number,
  hgt: number,
  settings: Settings,
  dpr = Math.min(window.devicePixelRatio || 1, 2),
): Anaglyph {
  const eyes = new Anaglyph(canvas, w, hgt, { left: eyeColor("left", settings), right: eyeColor("right", settings) }, dpr);
  canvas.style.removeProperty("width");
  canvas.style.removeProperty("height");
  return eyes;
}

function seedOf(id: string): number {
  let s = 7;
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return s;
}

/** 在画布上画出游戏的预览图：由游戏自己的代码现场画，和真实画面一致。
 *  用 2 倍分辨率出图，再由样式缩进去，线条和文字更干净。画面自己带黑底 */
export function paintThumb(canvas: HTMLCanvasElement, def: GameDef, size: { w: number; h: number }): void {
  const eyes = anaglyphOn(canvas, size.w, size.h, loadSettings(), 2);
  def.preview(eyes, size.w, size.h, new Rng(seedOf(def.id)));
}

/** 画一帧演示：老虎画给一只眼看，笼子画给另一只眼看，两只眼各往哪边挪、挪多少由 eyeOffsets 算 */
function drawDemo(eyes: Anaglyph, offset: number, settings: Settings): void {
  const { w, h: hgt } = DEMO;
  const o = eyeOffsets(offset);
  const tigerEye = settings.redEye;
  const other = tigerEye === "left" ? "right" : "left";
  const p = eyes.painter();
  eyes.clear();
  p.add(tigerEye, o[tigerEye], (ctx) => {
    ctx.translate(w / 2 - 40, hgt / 2 + 8);
    ctx.scale(0.62, 0.62);
    tiger(ctx);
  });
  p.add(other, o[other], (ctx) => {
    ctx.translate(w / 2 - 40, hgt / 2 + 8);
    ctx.scale(0.78, 0.78);
    cage(ctx, 400, 230, 8);
  });
  p.flush();
}

/**
 * 在一块已有的画布上放「老虎慢慢进出笼子」的小动画：戴上眼镜能看到它在笼子前后移动。
 * 返回停下来用的函数。系统设置减少动效时只画静止的一帧
 */
export function startDemo(canvas: HTMLCanvasElement, settings: Settings): () => void {
  const eyes = anaglyphOn(canvas, DEMO.w, DEMO.h, settings, 2);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    drawDemo(eyes, 0, settings);
    return () => {};
  }
  let raf = 0;
  let last = 0;
  const frame = (time: number) => {
    raf = requestAnimationFrame(frame);
    if (time - last < 48) return;
    last = time;
    drawDemo(eyes, Math.sin(time / 1500) * 30, settings);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

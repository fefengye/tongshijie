import type { Eye, Settings } from "./settings";

type RGB = readonly [number, number, number];

const RED: RGB = [255, 0, 0];
/** 另一只眼睛看到的颜色，按眼镜类型选 */
const OTHER: Record<Settings["filter"], RGB> = {
  "red-cyan": [0, 255, 255],
  "red-green": [0, 255, 0],
  "red-blue": [0, 120, 255],
};

type ColorSettings = Pick<Settings, "redEye" | "filter" | "level">;

/** 只有 `eye` 能看到的颜色：纯色画在黑底上，另一只眼的镜片会把它滤掉 */
export function eyeColor(eye: Eye, s: ColorSettings): string {
  const rgb = eye === s.redEye ? RED : OTHER[s.filter];
  const k = s.level[eye];
  return `rgb(${Math.round(rgb[0] * k)} ${Math.round(rgb[1] * k)} ${Math.round(rgb[2] * k)})`;
}

/** 两只眼都能看到的颜色 */
export const BOTH_COLOR = "#d4d8dc";

export type DrawFn = (ctx: CanvasRenderingContext2D) => void;

/**
 * 红蓝眼镜分眼渲染器。
 *
 * 每只眼的画面先在离屏图层上按白色画好，再整体染成那只眼的颜色，最后叠加到黑底画布上。
 * 游戏代码只管"画什么给哪只眼看"，颜色和叠加方式都集中在这里。
 */
export class Anaglyph {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly layer: HTMLCanvasElement;
  private readonly layerCtx: CanvasRenderingContext2D;
  private readonly colors: Record<Eye, string>;
  private dpr: number;
  private w: number;
  private h: number;

  constructor(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    colors: Record<Eye, string>,
    dpr = Math.min(window.devicePixelRatio || 1, 2),
  ) {
    this.canvas = canvas;
    this.colors = colors;
    this.dpr = dpr;
    this.w = width;
    this.h = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D 不可用");
    this.ctx = ctx;
    this.layer = document.createElement("canvas");
    const layerCtx = this.layer.getContext("2d");
    if (!layerCtx) throw new Error("Canvas 2D 不可用");
    this.layerCtx = layerCtx;
    this.applySize();
  }

  get width(): number {
    return this.w;
  }

  get height(): number {
    return this.h;
  }

  resize(width: number, height: number): void {
    this.w = width;
    this.h = height;
    this.applySize();
  }

  private applySize(): void {
    for (const c of [this.canvas, this.layer]) {
      c.width = Math.max(1, Math.round(this.w * this.dpr));
      c.height = Math.max(1, Math.round(this.h * this.dpr));
    }
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    // 两个画布的坐标系都按 CSS 像素来，高分屏（dpr > 1）下内容才不会缩在角落里
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** 清成纯黑：黑底下镜片串扰最小 */
  clear(): void {
    const { ctx } = this;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    // 不依赖当前变换，整张画布都清到
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  /** 画只有 `eye` 能看到的内容，按白色画，这里负责染色和叠加 */
  eye(eye: Eye, fn: DrawFn, dx = 0, scale = 1): void {
    const l = this.layerCtx;
    l.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, this.w, this.h);
    l.save();
    this.place(l, dx, scale);
    fn(l);
    l.restore();
    l.globalCompositeOperation = "source-in";
    l.fillStyle = this.colors[eye];
    l.fillRect(0, 0, this.w, this.h);
    this.ctx.globalCompositeOperation = "lighter";
    // 源区域按图层画布的像素算，目标区域按 CSS 像素算，两边都不受 dpr 影响
    this.ctx.drawImage(this.layer, 0, 0, this.layer.width, this.layer.height, 0, 0, this.w, this.h);
    this.ctx.globalCompositeOperation = "source-over";
  }

  /** 画两只眼都能看到的内容（灰色） */
  both(fn: DrawFn, dx = 0, scale = 1): void {
    const c = this.ctx;
    c.save();
    this.place(c, dx, scale);
    c.fillStyle = BOTH_COLOR;
    c.strokeStyle = BOTH_COLOR;
    fn(c);
    c.restore();
  }

  /** 以画面中心为基准平移和缩放 */
  private place(c: CanvasRenderingContext2D, dx: number, scale: number): void {
    c.translate(this.w / 2 + dx, this.h / 2);
    if (scale !== 1) c.scale(scale, scale);
    c.translate(-this.w / 2, -this.h / 2);
  }

  painter(): Painter {
    return new Painter(this);
  }
}

/**
 * 把一帧里的绘制按图层归并，每只眼只合成一次。
 * 一帧里多次调用 Anaglyph.eye() 会反复整屏合成，画面大时掉帧。
 */
export class Painter {
  private readonly lists: Record<Eye | "both", Array<{ dx: number; fn: DrawFn }>> = {
    left: [],
    right: [],
    both: [],
  };

  constructor(private readonly eyes: Anaglyph) {}

  add(eye: Eye | "both", dx: number, fn: DrawFn): void {
    this.lists[eye].push({ dx, fn });
  }

  flush(): void {
    for (const eye of ["left", "right", "both"] as const) {
      const items = this.lists[eye];
      if (items.length === 0) continue;
      const draw = (ctx: CanvasRenderingContext2D) => {
        for (const { dx, fn } of items) {
          ctx.save();
          if (dx !== 0) ctx.translate(dx, 0);
          fn(ctx);
          ctx.restore();
        }
      };
      if (eye === "both") this.eyes.both(draw);
      else this.eyes.eye(eye, draw);
      items.length = 0;
    }
  }
}

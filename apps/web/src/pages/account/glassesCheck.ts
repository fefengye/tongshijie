import type { Anaglyph } from "@/core/anaglyph";
import { circle, star, text } from "@/games/draw";

/** 眼镜自检图：两个词分别只给一只眼看。左眼看得到「左眼」和一个圆环，右眼看得到「右眼」和一个星形 */
export function drawGlassesCheck(eyes: Anaglyph): void {
  const w = eyes.width;
  const hgt = eyes.height;
  eyes.clear();
  const p = eyes.painter();
  p.add("left", 0, (ctx) => {
    text(ctx, "左眼", w * 0.27, hgt * 0.42, 40);
    circle(ctx, w * 0.27, hgt * 0.78, 15);
    ctx.lineWidth = 5;
    ctx.stroke();
  });
  p.add("right", 0, (ctx) => {
    text(ctx, "右眼", w * 0.73, hgt * 0.42, 40);
    star(ctx, w * 0.73, hgt * 0.78, 20, 8, 4);
    ctx.fill();
  });
  p.flush();
}

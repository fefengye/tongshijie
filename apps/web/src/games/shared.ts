import { me } from "../core/auth";
import { type DrawFn, type Painter } from "../core/anaglyph";
import { demandToPx, eyeOffsets, type EyeOffsets } from "../core/optics";
import { unsentOf } from "../core/recorder";
import { previous as lastValue, stats } from "../core/stats";
import type { GameWorld } from "./types";

/** "集合负荷"换算成像素 */
export function loadPx(world: GameWorld): number {
  return demandToPx(world.options.load ?? 0, world.geometry);
}

/** 给定相对视差（像素），加上集合负荷后两只眼图层各自的位移 */
export function offsetsFor(world: GameWorld, disparityPx = 0): EyeOffsets {
  return eyeOffsets(loadPx(world) + disparityPx);
}

/** 两只眼都要看到的内容（文字、标记等）：分别画进两个图层，叠起来是白色，并且落在指定的深度上 */
export function binocular(p: Painter, o: EyeOffsets, fn: DrawFn): void {
  p.add("left", o.left, fn);
  p.add("right", o.right, fn);
}

/** 上次这个指标的值（没有则 null），用来给下一次训练定起点 */
export function previous(gameId: string, metric: string): number | null {
  const userId = me()?.user.id ?? "";
  return lastValue(stats(), gameId, metric, unsentOf(userId));
}

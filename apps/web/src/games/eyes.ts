import type { Eye } from "../core/settings";

/** 资料里没选非主视眼时，开始前提一句 */
export const PICK_EYE_HINT = "到「我的」里选一下非主视眼，关键的画面就会交给它来练。";

export const eyeName = (eye: Eye): string => (eye === "left" ? "左眼" : "右眼");

export const otherEye = (eye: Eye): Eye => (eye === "left" ? "right" : "left");

const ORDER: readonly Eye[] = ["left", "right"];

/**
 * 关键的画面交给哪只眼看（练弱眼）。选了非主视眼就一直是它；
 * 没选时两只眼轮着来，一轮一换，谁都不落下。round 是游戏自己数的轮次
 */
export function keyEye(weak: Eye | null, round: number): Eye {
  return weak ?? ORDER[((Math.trunc(round) % 2) + 2) % 2];
}

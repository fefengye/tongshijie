import { fallingBlocks } from "./blocks";
import { ringAlign } from "./align";
import { fmtAmount, fmtArcsec } from "../core/format";
import { fusionGames } from "./fusion";
import { forestFlight } from "./flight";
import { convergeDots, divergeDots } from "./dotFuse";
import { hiddenE } from "./rdsGame";
import { aimShoot } from "./shoot";
import { matchPairs } from "./pairs";
import { nearBalls, ringDepth } from "./stereo";
import { oddShape } from "./oddShape";
import { popQuadrant } from "./popQuad";
import { sameDepth } from "./sameDepth";
import { tigerCage } from "./tiger";
import { traceLines } from "./trace";
import type { BestSpec, GameDef } from "./types";
import { vergenceRange } from "./vergence";

const amount = (v: number) => fmtAmount(v, 1);
const hold: BestSpec = { key: "peak", dir: "max", label: "最佳", format: amount };
const stereo: BestSpec = { key: "threshold", dir: "min", label: "最佳", format: fmtArcsec };

const BEST: Record<string, BestSpec> = {
  "trace-lines": { key: "correct", dir: "max", label: "最佳", format: (v) => `${v} 题` },
  "tiger-cage": hold,
  "falling-blocks": { key: "lines", dir: "max", label: "最佳", format: (v) => `${v} 行` },
  "forest-flight": { key: "passed", dir: "max", label: "最佳", format: (v) => `${v} 根` },
  "aim-shoot": { key: "hits", dir: "max", label: "最佳", format: (v) => `${v} 中` },
  "match-pairs": { key: "rounds", dir: "max", label: "最佳", format: (v) => `${v} 副` },
  "hold-converge": hold,
  "manual-converge": hold,
  "converge-dots": hold,
  "hold-diverge": hold,
  "manual-diverge": hold,
  "diverge-dots": hold,
  "vergence-range": { key: "bo", dir: "max", label: "集合最佳", format: amount },
  "ring-align": { key: "peak", dir: "max", label: "两边都对到", format: amount },
  "near-balls": stereo,
  "hidden-e": stereo,
  "ring-depth": stereo,
  "odd-shape": stereo,
  "pop-quadrant": stereo,
  "same-depth": stereo,
};

/** 全部游戏。列表里的先后由 games/catalog.ts 排（难度低的在前），这里的顺序只是难度相同时的先后 */
export const GAMES: GameDef[] = [
  traceLines,
  tigerCage,
  fallingBlocks,
  forestFlight,
  aimShoot,
  matchPairs,
  ...fusionGames.slice(0, 2),
  convergeDots,
  vergenceRange,
  ...fusionGames.slice(2),
  divergeDots,
  ringAlign,
  nearBalls,
  sameDepth,
  hiddenE,
  ringDepth,
  oddShape,
  popQuadrant,
].map((g) => ({ ...g, best: BEST[g.id] }));

export function findGame(id: string): GameDef | undefined {
  return GAMES.find((g) => g.id === id);
}

export const GAME_NAMES: Record<string, string> = Object.fromEntries(GAMES.map((g) => [g.id, g.name]));

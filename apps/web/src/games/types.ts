import type { Anaglyph } from "../core/anaglyph";
import type { Geometry } from "../core/optics";
import { fmtDelta } from "../core/format";
import type { PhoriaChoice } from "../core/phoria";
import type { Rng } from "../core/rng";
import type { Eye, Settings } from "../core/settings";
import type { GameShell } from "./shell";
import type { Side } from "./tips";

export type Category = "simultaneous" | "fusion" | "stereo";

/** 难度标记：入门、进阶、高阶。人工标的，不跟着成绩变 */
export type Difficulty = "beginner" | "intermediate" | "advanced";

export const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  beginner: "入门",
  intermediate: "进阶",
  advanced: "高阶",
};

export interface GameOptions {
  [key: string]: number;
}

/** 游戏能拿到的运行环境。w / h 是画面可用尺寸，窗口变化后会更新 */
export interface GameWorld {
  shell: GameShell;
  eyes: Anaglyph;
  w: number;
  h: number;
  rng: Rng;
  settings: Settings;
  geometry: Geometry;
  options: GameOptions;
  /** 这个人的隐斜类型。提示和结算里的说明按它换 */
  phoria: PhoriaChoice;
  /** 资料里选的非主视眼；没选过是 null。关键的画面交给它看（见 games/eyes.ts） */
  weakEye: Eye | null;
}

export type PointerKind = "down" | "up" | "move";

export interface Game {
  update?(dt: number, t: number): void;
  render?(): void;
  onResize?(w: number, h: number): void;
  onPointer?(x: number, y: number, kind: PointerKind): void;
  onKey?(key: string, repeat: boolean): void;
  onHold?(held: boolean): void;
  /** 写进训练记录的指标 */
  metrics?(): Record<string, number>;
}

export interface OptionDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  def: number;
  format?: (v: number) => string;
}

export interface ResultRow {
  label: string;
  value: string;
  note?: string;
}

/** 卡片上显示的"最佳成绩"取哪个指标 */
export interface BestSpec {
  key: string;
  dir: "max" | "min";
  label: string;
  format: (v: number) => string;
}

export interface GameDef {
  id: string;
  category: Category;
  name: string;
  en: string;
  blurb: string;
  how: string[];
  /** 训练提示，按隐斜类型分开写。这一类没写的就不显示 */
  tip?: Partial<Record<PhoriaChoice, string>>;
  /** 游戏中底部常驻的操作提示 */
  controls: string;
  seconds: number;
  classic?: boolean;
  /** 难度标记：卡片上标出来，列表里入门的排在前面 */
  difficulty: Difficulty;
  /** 双眼融合的游戏练的是哪一侧：集合、散开，或者两边都练。别的类别不写 */
  side?: Side | "mixed";
  /** 关键的画面交给非主视眼看（练弱眼）。开始前说明交给哪只眼；资料里没选时两只眼轮着来并提醒去选 */
  weakEye?: boolean;
  /** 需要一个"按住 = 单一清晰"的按钮 */
  hold?: boolean;
  options?: OptionDef[];
  best?: BestSpec;
  result?(metrics: Record<string, number>, phoria: PhoriaChoice): ResultRow[];
  create(world: GameWorld): Game;
  preview(eyes: Anaglyph, w: number, h: number, rng: Rng): void;
}

export const CATEGORIES: ReadonlyArray<{ id: Category; name: string; en: string; line: string }> = [
  { id: "simultaneous", name: "同时视", en: "Simultaneous Perception", line: "两只眼同时看到各自的画面" },
  { id: "fusion", name: "双眼融合", en: "Fusion", line: "把两只眼的画面合成一个" },
  { id: "stereo", name: "立体视", en: "Stereopsis", line: "看出哪个近、哪个远" },
];

export const CATEGORY_NAMES: Record<Category, string> = {
  simultaneous: "同时视",
  fusion: "双眼融合",
  stereo: "立体视",
};

/** "集合负荷"：在做游戏的同时额外保持多少集合量。0 = 不加 */
export const LOAD_OPTION: OptionDef = {
  key: "load",
  label: "集合负荷",
  min: 0,
  max: 16,
  step: 1,
  def: 0,
  format: (v) => (v === 0 ? "不加" : fmtDelta(v, 0)),
};

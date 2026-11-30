import { DEFAULT_PX_PER_CM, type Geometry } from "./optics";

export type Eye = "left" | "right";
export type FilterKind = "red-cyan" | "red-green" | "red-blue";

export interface Settings {
  /** 哪只眼睛透过红色镜片看 */
  redEye: Eye;
  filter: FilterKind;
  /** 每只眼图层的亮度，0.35–1 */
  level: Record<Eye, number>;
  /** 尺子校准：1 厘米等于多少 CSS 像素 */
  pxPerCm: number;
  /** 眼睛到屏幕的距离，厘米 */
  distanceCm: number;
  /** 是否完成过准备向导 */
  ready: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  redEye: "left",
  filter: "red-cyan",
  level: { left: 1, right: 1 },
  pxPerCm: DEFAULT_PX_PER_CM,
  distanceCm: 50,
  ready: false,
};

const KEY = "eye-exercise/settings/v1";

/** 供"清空全部数据"使用 */
export const SETTINGS_KEY = KEY;

type Readable = Pick<Storage, "getItem">;
type Writable = Pick<Storage, "setItem">;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 读出设置并逐字段校验，坏数据回落到默认值，不让一个字段拖垮整个应用 */
export function loadSettings(storage: Readable = localStorage): Settings {
  const d = DEFAULT_SETTINGS;
  let raw: unknown = null;
  try {
    const text = storage.getItem(KEY);
    raw = text ? JSON.parse(text) : null;
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== "object") return structuredClone(d);
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number, lo: number, hi: number) =>
    typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;

  return {
    redEye: r.redEye === "right" ? "right" : "left",
    filter: r.filter === "red-green" || r.filter === "red-blue" ? r.filter : "red-cyan",
    level: {
      left: num((r.level as Record<string, unknown> | undefined)?.left, d.level.left, 0.35, 1),
      right: num((r.level as Record<string, unknown> | undefined)?.right, d.level.right, 0.35, 1),
    },
    pxPerCm: num(r.pxPerCm, d.pxPerCm, 10, 200),
    distanceCm: num(r.distanceCm, d.distanceCm, 20, 150),
    ready: r.ready === true,
  };
}

export function saveSettings(s: Settings, storage: Writable = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 隐私模式等场景下存储不可用：设置只在本次会话内生效
  }
}

export function geometryOf(s: Settings): Geometry {
  return { pxPerCm: s.pxPerCm, distanceCm: s.distanceCm };
}

export const FILTER_LABELS: Record<FilterKind, string> = {
  "red-cyan": "红蓝（青）",
  "red-green": "红绿",
  "red-blue": "红蓝（深蓝）",
};

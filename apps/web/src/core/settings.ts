import type { GlassesPatch, GlassesSettings } from "@eye/shared";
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
  /** 训练时的声音：短音效和加油台词 */
  sound: boolean;
  /** 训练时在画布旁边显示加油的形象 */
  mascot: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  redEye: "left",
  filter: "red-cyan",
  level: { left: 1, right: 1 },
  pxPerCm: DEFAULT_PX_PER_CM,
  distanceCm: 50,
  ready: false,
  sound: true,
  mascot: true,
};

const KEY = "eye-exercise/settings/v1";

/** 供"清空本机数据"使用 */
export const SETTINGS_KEY = KEY;

type Readable = Pick<Storage, "getItem">;
type Writable = Pick<Storage, "setItem">;
type Store = Pick<Storage, "getItem" | "setItem">;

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
    // 只有明确存了 false 才算关着；旧版本存的数据里没有这两项，按默认的开启处理
    sound: r.sound !== false,
    mascot: r.mascot !== false,
  };
}

export function saveSettings(s: Settings, storage: Writable = localStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 隐私模式等场景下存储不可用：设置只在本次会话内生效
  }
}

/**
 * 设置分两层。
 * 眼镜相关的三项——红色镜片在哪只眼前、镜片类型、两眼亮度——跟着账号走，
 * 权威版本在服务器上，这里存的是它的镜像，游戏渲染时同步读的就是它。
 * 观看距离、尺子校准、是否完成准备是跟设备走的，只存在本机。
 * 训练时的声音和加油形象也是本机的：有没有外放、在不在安静的环境、谁在这台设备上练，都只和这台设备有关。
 */

/** 把账号上的眼镜设置写进本机设置，设备相关的字段保持不变 */
export function applyGlasses(g: GlassesSettings, storage: Store = localStorage): Settings {
  const next = { ...loadSettings(storage), redEye: g.redEye, filter: g.filter, level: { ...g.level } };
  saveSettings(next, storage);
  return next;
}

/** 只改眼镜相关的三项并写回本机 */
export function saveGlassesLocally(patch: GlassesPatch, storage: Store = localStorage): Settings {
  const current = loadSettings(storage);
  const next: Settings = { ...current };
  if (patch.redEye) next.redEye = patch.redEye;
  if (patch.filter) next.filter = patch.filter;
  if (patch.level) next.level = { ...patch.level };
  saveSettings(next, storage);
  return next;
}

/** 跟设备走的几项 */
export type DevicePatch = Partial<Pick<Settings, "pxPerCm" | "distanceCm" | "ready" | "sound" | "mascot">>;

/**
 * 只改跟设备有关的几项并写回本机。眼镜那三项以存储里的为准：
 * 可能刚在「眼镜校准」里改过，拿另一处手里的一份旧值整个写回去会把它们盖掉
 */
export function saveDeviceLocally(patch: DevicePatch, storage: Store = localStorage): Settings {
  const next: Settings = { ...loadSettings(storage), ...patch };
  saveSettings(next, storage);
  return next;
}
export function resetDeviceSettings(storage: Store = localStorage): void {
  const current = loadSettings(storage);
  saveSettings({ ...structuredClone(DEFAULT_SETTINGS), redEye: current.redEye, filter: current.filter, level: { ...current.level } }, storage);
}

export function geometryOf(s: Settings): Geometry {
  return { pxPerCm: s.pxPerCm, distanceCm: s.distanceCm };
}

export const FILTER_LABELS: Record<FilterKind, string> = {
  "red-cyan": "红蓝（青）",
  "red-green": "红绿",
  "red-blue": "红蓝（深蓝）",
};

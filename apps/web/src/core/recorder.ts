import type { SessionBatch, SessionInput, SessionView } from "@eye/shared";
import { ApiError, client, request } from "./api";
import { applyLocal } from "./stats";
import { loadSettings, type Settings } from "./settings";
import { localDateOf } from "./storage";

/**
 * 训练记录的上传。
 * 每场结束先记进本机的待上传队列（按账号分开），然后马上试着上传；
 * 传不上去就留在队列里，下次登录、联网或者再练完一场时重试。
 */
const KEY = "eye-exercise/outbox/v1";
/** 服务器认为不合规的记录单独留底，不堵住后面的 */
const REJECTED_KEY = "eye-exercise/rejected/v1";
/** 一次最多上报的条数 */
const BATCH = 200;

type Queue = Record<string, SessionInput[]>;
type Store = Pick<Storage, "getItem" | "setItem">;

/** 浏览器存储不可用时，这次会话内至少还留在内存里。按存储实例分开 */
const memoryQueues = new WeakMap<Store, Queue>();
const memoryRejected = new WeakMap<Store, SessionInput[]>();

const listeners = new Set<() => void>();
function notify(): void {
  for (const fn of listeners) fn();
}

/** 待上传的数量变化时调用。返回取消订阅的函数 */
export function onOutbox(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function readQueue(storage: Store): Queue {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Queue;
  } catch {
    // 读不出来就用内存里的
  }
  return memoryQueues.get(storage) ?? {};
}

function writeQueue(storage: Store, queue: Queue): void {
  memoryQueues.set(storage, queue);
  try {
    storage.setItem(KEY, JSON.stringify(queue));
  } catch {
    // 存储不可用：留在内存里
  }
}

function readRejected(storage: Store): SessionInput[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(REJECTED_KEY) ?? "null");
    if (Array.isArray(raw)) return raw as SessionInput[];
  } catch {
    // 读不出来就用内存里的
  }
  return memoryRejected.get(storage) ?? [];
}

function writeRejected(storage: Store, items: SessionInput[]): void {
  memoryRejected.set(storage, items);
  try {
    storage.setItem(REJECTED_KEY, JSON.stringify(items));
  } catch {
    // 存储不可用：留在内存里
  }
}

/** 局域网的 http 地址上 crypto.randomUUID 不可用，这时用 getRandomValues 拼一个 */
export function uuid(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const toView = (s: SessionInput): SessionView => ({
  id: s.id,
  gameId: s.gameId,
  endedAt: new Date(s.endedAt).toISOString(),
  localDate: s.localDate,
  seconds: s.seconds,
  score: s.score,
  metrics: s.metrics,
  options: s.options ?? {},
  early: s.early ?? false,
  planId: s.planId ?? null,
  planStep: s.planStep ?? null,
  imported: false,
});

export interface RecordInput {
  gameId: string;
  seconds: number;
  score: number;
  metrics: Record<string, number>;
  /** 当时选的参数，如集合负荷 */
  options?: Record<string, number>;
  /** 用户是否点了"结束并结算" */
  early?: boolean;
  /** 从计划入口启动时：哪个计划的第几步 */
  plan?: { id: string; step: number } | null;
}

export interface Recorded {
  view: SessionView;
  /** 上传是否成功（这一场已经不在队列里） */
  uploaded: Promise<boolean>;
}

/** 记下一场训练：先进待上传队列并更新本地汇总，然后马上试着上传 */
export function recordSession(r: RecordInput, userId: string, storage: Store = localStorage, settings: Settings = loadSettings()): Recorded {
  const input: SessionInput = {
    id: uuid(),
    gameId: r.gameId,
    endedAt: Date.now(),
    localDate: localDateOf(),
    seconds: r.seconds,
    score: r.score,
    metrics: r.metrics,
    options: r.options ?? {},
    early: r.early ?? false,
    planId: r.plan?.id ?? null,
    planStep: r.plan?.step ?? null,
    settingsSnapshot: {
      redEye: settings.redEye,
      filter: settings.filter,
      levelLeft: settings.level.left,
      levelRight: settings.level.right,
      distanceCm: settings.distanceCm,
      pxPerCm: settings.pxPerCm,
    },
    appVersion: import.meta.env.APP_VERSION,
  };
  const queue = readQueue(storage);
  writeQueue(storage, { ...queue, [userId]: [...(queue[userId] ?? []), input] });
  const view = toView(input);
  applyLocal(view);
  notify();
  return { view, uploaded: flushOutbox(userId, undefined, storage).then((left) => left === 0, () => false) };
}

/** 这个人还没传上去的记录 */
export function unsentOf(userId: string, storage: Store = localStorage): SessionInput[] {
  return readQueue(storage)[userId] ?? [];
}

export function pendingCount(userId: string, storage: Store = localStorage): number {
  return unsentOf(userId, storage).length;
}

/** 被服务器拒收、留底在本机的记录数 */
export function rejectedCount(storage: Store = localStorage): number {
  return readRejected(storage).length;
}

export function discardRejected(storage: Store = localStorage): void {
  writeRejected(storage, []);
}

type Deliver = (batch: SessionBatch) => Promise<void>;

const upload: Deliver = (batch) => request(() => client.api.sessions.$post({ json: batch })).then(() => undefined);

/** 从队列里去掉这几条（按 id 对）。中途可能有新记录进来，所以重新读一遍再去掉 */
function without(ids: Set<string>, queue: Queue, userId: string): Queue {
  return { ...queue, [userId]: (queue[userId] ?? []).filter((s) => !ids.has(s.id)) };
}

/**
 * 把某个账号的待上传记录都传上去，返回还剩几条。
 * 网络或登录问题时剩下的留在队列里下次再传；
 * 服务器认为不合规的（400）挪到留底处，不让它们堵住后面的。
 */
export async function flushOutbox(userId: string, deliver: Deliver = upload, storage: Store = localStorage): Promise<number> {
  for (let round = 0; round < 50; round++) {
    const queue = readQueue(storage);
    const batch = queue[userId]?.slice(0, BATCH) ?? [];
    if (!batch.length) break;
    try {
      await deliver({ sessions: batch });
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) writeRejected(storage, [...readRejected(storage), ...batch]);
      else break;
    }
    const ids = new Set(batch.map((s) => s.id));
    writeQueue(storage, without(ids, readQueue(storage), userId));
    notify();
  }
  notify();
  return pendingCount(userId, storage);
}

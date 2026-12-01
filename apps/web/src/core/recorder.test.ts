import { beforeEach, describe, expect, it } from "vitest";
import type { SessionBatch } from "@eye/shared";
import { ApiError, NetworkError } from "./api";
import { flushOutbox, pendingCount, recordSession, rejectedCount, unsentOf, uuid } from "./recorder";
import { clearStats, stats } from "./stats";
import { DEFAULT_SETTINGS } from "./settings";
import { localDateOf } from "./storage";

type Deliver = (batch: SessionBatch) => Promise<void>;

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const settings = { ...DEFAULT_SETTINGS, redEye: "right" as const, distanceCm: 65 };
const play = (storage: Storage, userId = "u1", n = 1) => {
  for (let i = 0; i < n; i++) recordSession({ gameId: "trace-lines", seconds: 90, score: i, metrics: { correct: 6 } }, userId, storage, settings);
};

/** 记下每次收到的批次，可以指定第几次失败 */
function sink(fail: (call: number, batch: SessionBatch) => Error | null = () => null) {
  const batches: SessionBatch[] = [];
  const deliver: Deliver = async (batch) => {
    const error = fail(batches.length, batch);
    batches.push(batch);
    if (error) throw error;
  };
  return { batches, deliver };
}

beforeEach(clearStats);

describe("记下一场训练", () => {
  it("进入这个账号的待上传队列，带上当时选的参数和设置快照，并立刻更新本地汇总", async () => {
    const storage = fakeStorage();
    const { uploaded } = recordSession({ gameId: "trace-lines", seconds: 90, score: 50, metrics: { correct: 6 }, options: { load: 4 }, early: true }, "u1", storage, settings);
    // 没有服务器，传不上去：留在队列里
    expect(await uploaded).toBe(false);
    const [s] = unsentOf("u1", storage);
    expect(s).toMatchObject({ gameId: "trace-lines", seconds: 90, score: 50, metrics: { correct: 6 }, options: { load: 4 }, early: true, localDate: localDateOf() });
    expect(s.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(s.settingsSnapshot).toMatchObject({ redEye: "right", distanceCm: 65 });
    expect(stats()?.count).toBe(1);
  });

  it("不同账号的队列互不影响", () => {
    const storage = fakeStorage();
    play(storage, "u1", 2);
    play(storage, "u2");
    expect(pendingCount("u1", storage)).toBe(2);
    expect(pendingCount("u2", storage)).toBe(1);
    expect(pendingCount("u3", storage)).toBe(0);
  });

  it("uuid 的格式正确", () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("补传", () => {
  it("传成功后从队列里去掉", async () => {
    const storage = fakeStorage();
    play(storage, "u1", 3);
    const { batches, deliver } = sink();
    expect(await flushOutbox("u1", deliver, storage)).toBe(0);
    expect(batches).toHaveLength(1);
    expect(batches[0].sessions).toHaveLength(3);
    expect(pendingCount("u1", storage)).toBe(0);
    expect(JSON.parse(storage.getItem("eye-exercise/outbox/v1") ?? "{}")).toEqual({ u1: [] });
  });

  it("没有待传的不发请求", async () => {
    const { batches, deliver } = sink();
    expect(await flushOutbox("u1", deliver, fakeStorage())).toBe(0);
    expect(batches).toHaveLength(0);
  });

  it("网络或登录问题时留在队列里，下次再传", async () => {
    const storage = fakeStorage();
    play(storage);
    const first = sink(() => new NetworkError());
    expect(await flushOutbox("u1", first.deliver, storage)).toBe(1);
    const second = sink(() => new ApiError(401, "unauthorized", "请先登录"));
    expect(await flushOutbox("u1", second.deliver, storage)).toBe(1);
    expect(rejectedCount(storage)).toBe(0);
    const third = sink();
    expect(await flushOutbox("u1", third.deliver, storage)).toBe(0);
  });

  it("服务器认为不合规的挪到留底处，不堵住后面的", async () => {
    const storage = fakeStorage();
    play(storage);
    const { deliver } = sink(() => new ApiError(400, "invalid", "提交的内容有误"));
    expect(await flushOutbox("u1", deliver, storage)).toBe(0);
    expect(rejectedCount(storage)).toBe(1);
  });

  it("一次最多传 200 条，多的下一轮再传", async () => {
    const storage = fakeStorage();
    play(storage, "u1", 205);
    const { batches, deliver } = sink();
    expect(await flushOutbox("u1", deliver, storage)).toBe(0);
    expect(batches.map((b) => b.sessions.length)).toEqual([200, 5]);
  });

  it("只传这个账号的记录", async () => {
    const storage = fakeStorage();
    play(storage, "u1");
    play(storage, "u2", 2);
    const { batches, deliver } = sink();
    await flushOutbox("u1", deliver, storage);
    expect(batches.flatMap((b) => b.sessions)).toHaveLength(1);
    expect(pendingCount("u2", storage)).toBe(2);
  });
});

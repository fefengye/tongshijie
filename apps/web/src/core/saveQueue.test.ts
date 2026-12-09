import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSaveQueue } from "./saveQueue";

/** 手动控制结束的保存：resolve(n) 让第 n 次结束 */
function trackedSend() {
  const pending: Array<() => void> = [];
  const send = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        pending.push(resolve);
      }),
  );
  return { send, pending };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("保存的排队", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("一次一次传：上一次没结束，下一次不开始", async () => {
    const { send, pending } = trackedSend();
    const queue = createSaveQueue(send, { saved: () => {}, failed: () => {} });
    queue.push();
    queue.push();
    queue.push();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);

    pending[0]!();
    await flush();
    expect(send).toHaveBeenCalledTimes(2);
    pending[1]!();
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
    pending[2]!();
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("成功了通知一次", async () => {
    const send = vi.fn(async () => {});
    const hooks = { saved: vi.fn(), failed: vi.fn() };
    createSaveQueue(send, hooks).push();
    await flush();
    expect(hooks.saved).toHaveBeenCalledTimes(1);
    expect(hooks.failed).not.toHaveBeenCalled();
  });

  it("一次失败不影响后面的", async () => {
    const err = new Error("网络问题");
    const send = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const hooks = { saved: vi.fn(), failed: vi.fn() };
    const queue = createSaveQueue(send, hooks);
    queue.push();
    queue.push();
    await flush();
    expect(hooks.failed).toHaveBeenCalledWith(err);
    expect(hooks.saved).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("等手停下来再传：连续改动只传最后一次", async () => {
    const send = vi.fn(async () => {});
    const hooks = { saved: vi.fn(), failed: vi.fn() };
    const queue = createSaveQueue(send, hooks, 400);
    queue.pushSoon();
    await vi.advanceTimersByTimeAsync(300);
    queue.pushSoon();
    await vi.advanceTimersByTimeAsync(300);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(send).toHaveBeenCalledTimes(1);
    expect(hooks.saved).toHaveBeenCalledTimes(1);
  });

  it("离开页面时把还没到时间的那次取消", async () => {
    const send = vi.fn(async () => {});
    const queue = createSaveQueue(send, { saved: () => {}, failed: () => {} }, 400);
    queue.pushSoon();
    queue.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).not.toHaveBeenCalled();
  });

  it("取消只管还没到时间的，已经在传的照常结束", async () => {
    const { send, pending } = trackedSend();
    const hooks = { saved: vi.fn(), failed: vi.fn() };
    const queue = createSaveQueue(send, hooks, 400);
    queue.push();
    queue.pushSoon();
    await flush();
    queue.cancel();
    pending[0]!();
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(hooks.saved).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

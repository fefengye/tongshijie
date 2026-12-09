/**
 * 保存的排队。设置页改一下就传一次，传的次数可能很密：
 * - 一次一次排队传，保证后发的不会先到（后发的是更新的值，先到的话会被旧的盖回去）。
 * - 滑块这种连续的改动等手停下来再传：这段时间里又有改动就重新计时。
 * 一次失败不影响后面的：失败的这次由调用方提示，下一次改动会把完整的值再传一遍。
 */
export interface SaveQueueHooks {
  /** 传成功了 */
  saved: () => void;
  /** 没传上去。err 是接口或网络抛出的错误 */
  failed: (err: unknown) => void;
}

export function createSaveQueue(send: () => Promise<void>, hooks: SaveQueueHooks, delayMs = 400): { push: () => void; pushSoon: () => void; cancel: () => void } {
  let chain = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** 马上排队 */
  const push = (): void => {
    chain = chain.then(async () => {
      try {
        await send();
        hooks.saved();
      } catch (err) {
        hooks.failed(err);
      }
    });
  };

  /** 等一会儿再排队，这段时间里再调用就重新计时 */
  const pushSoon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(push, delayMs);
  };

  /** 离开页面时把还没到时间的那次取消掉 */
  const cancel = (): void => {
    clearTimeout(timer);
  };

  return { push, pushSoon, cancel };
}

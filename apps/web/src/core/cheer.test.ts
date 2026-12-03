import { beforeEach, describe, expect, it } from "vitest";
import { Cheer, LINES, type CheerOptions, type LineKind } from "./cheer";

const KINDS: readonly LineKind[] = ["open", "streak", "level", "comfort", "done", "early"];

describe("内置的台词表", () => {
  it("每类 3 到 5 句，每句不超过 12 个字", () => {
    for (const kind of KINDS) {
      const pool = LINES[kind];
      expect(pool.length).toBeGreaterThanOrEqual(3);
      expect(pool.length).toBeLessThanOrEqual(5);
      for (const text of pool) expect(text.replace(/[^\u4e00-\u9fff]/g, "").length).toBeLessThanOrEqual(12);
    }
  });
});

describe("加油调度", () => {
  // 假的时钟：想让它是第几秒就是第几秒
  let clock = 0;
  const make = (opts: Partial<CheerOptions> = {}) => new Cheer({ countStreaks: true, now: () => clock, ...opts });
  /** 在第 second 秒作答一次 */
  const answerAt = (cheer: Cheer, second: number, ok = true) => {
    clock = second;
    return cheer.answer(ok);
  };

  beforeEach(() => {
    clock = 0;
  });

  it("开始时摆出加油的姿势，说一句开场台词", () => {
    const cheer = make({ lines: { open: ["甲"] } });
    expect(cheer.start()).toEqual({ pose: "cheer", line: { kind: "open", index: 0, text: "甲" }, sfx: null });
  });

  it("答对时换成竖大拇指并放答对的音效，答错时换成哎呀并放答错的音效，都不说话", () => {
    const cheer = make();
    cheer.start();
    expect(answerAt(cheer, 1)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 2, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
  });

  it("连续答对 5 次说一句连对台词，再连 5 次再说一句", () => {
    const cheer = make({ lines: { streak: ["乙"] } });
    cheer.start();
    for (const t of [20, 21, 22, 23]) expect(answerAt(cheer, t)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 24)).toEqual({ pose: "cheer", line: { kind: "streak", index: 0, text: "乙" }, sfx: "correct" });
    for (const t of [40, 41, 42, 43]) expect(answerAt(cheer, t)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 44)).toMatchObject({ pose: "cheer", line: { kind: "streak" } });
  });

  it("连续答错 3 次说一句安慰台词，中间答对过就连错从头数", () => {
    const cheer = make({ lines: { comfort: ["丙"] } });
    cheer.start();
    expect(answerAt(cheer, 20, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
    expect(answerAt(cheer, 21, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
    expect(answerAt(cheer, 22)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 23, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
    expect(answerAt(cheer, 24, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
    expect(answerAt(cheer, 25, false)).toEqual({ pose: "comfort", line: { kind: "comfort", index: 0, text: "丙" }, sfx: "wrong" });
  });

  it("答错一次，连对就从头数", () => {
    const cheer = make({ lines: { streak: ["乙"] } });
    cheer.start();
    for (const t of [20, 21, 22, 23]) answerAt(cheer, t);
    answerAt(cheer, 24, false);
    for (let i = 0; i < 4; i++) expect(answerAt(cheer, 25 + i)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 29)).toMatchObject({ line: { kind: "streak" } });
  });

  it("离上一句台词不到 15 秒时这一句不说，姿势和音效照常；隔够了再说", () => {
    const cheer = make({ lines: { open: ["甲"], streak: ["乙"] } });
    cheer.start();
    // 最后一下在第 12 秒连对满 5 次，离第 0 秒的开场台词不到 15 秒
    const soon = [8, 9, 10, 11, 12].map((t) => answerAt(cheer, t)).at(-1);
    expect(soon).toEqual({ pose: "cheer", line: null, sfx: "correct" });
    answerAt(cheer, 14, false);
    // 再连对 5 次，最后一下在第 30 秒，离上一句台词已经 30 秒
    const later = [20, 24, 27, 29, 30].map((t) => answerAt(cheer, t)).at(-1);
    expect(later).toMatchObject({ pose: "cheer", line: { kind: "streak" } });
  });

  it("结束语也守间隔：离上一句不到 15 秒就只庆祝、放音效，不再说一句", () => {
    const cheer = make({ lines: { done: ["戊"] } });
    cheer.start();
    clock = 10;
    expect(cheer.finish(false)).toEqual({ pose: "celebrate", line: null, sfx: "done" });
    clock = 40;
    cheer.start();
    clock = 70;
    expect(cheer.finish(false)).toEqual({ pose: "celebrate", line: { kind: "done", index: 0, text: "戊" }, sfx: "done" });
  });

  it("刚点了「再来一次」时上一场的结束语还近在耳边：开场只摆姿势，不说话", () => {
    const cheer = make({ lines: { open: ["甲"] } });
    cheer.start();
    clock = 60;
    cheer.finish(false);
    clock = 70;
    expect(cheer.start()).toEqual({ pose: "cheer", line: null, sfx: null });
    clock = 85;
    expect(cheer.start()).toMatchObject({ line: { kind: "open", text: "甲" } });
  });

  it("按住时立刻回到安静，按住期间的作答不计数，松开以后恢复", () => {
    const cheer = make({ lines: { streak: ["乙"] } });
    cheer.start();
    expect(cheer.hold(true)).toEqual({ pose: "idle", line: null, sfx: null });
    for (const t of [20, 21, 22, 23, 24, 25]) expect(answerAt(cheer, t)).toBeNull();
    cheer.hold(false);
    for (let i = 0; i < 4; i++) expect(answerAt(cheer, 30 + i)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    expect(answerAt(cheer, 34)).toMatchObject({ line: { kind: "streak" } });
  });

  it("带「按住」的游戏不数连对连错：只给小动作和音效，不说连对和安慰的台词", () => {
    const cheer = make({ countStreaks: false, lines: { streak: ["乙"], comfort: ["丙"] } });
    cheer.start();
    for (const t of [20, 21, 22, 23, 24, 25]) expect(answerAt(cheer, t)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    for (const t of [26, 27, 28]) expect(answerAt(cheer, t, false)).toEqual({ pose: "oops", line: null, sfx: "wrong" });
  });

  it("升级时摆加油的姿势，说一句升级台词，放升级的音效；按住时不升级", () => {
    const cheer = make({ lines: { level: ["丁"] } });
    cheer.start();
    clock = 20;
    expect(cheer.levelUp()).toEqual({ pose: "cheer", line: { kind: "level", index: 0, text: "丁" }, sfx: "level" });
    cheer.hold(true);
    expect(cheer.levelUp()).toBeNull();
  });

  it("同一类台词不连着重复", () => {
    // 随机数每次都抽到第一句
    const cheer = make({ lines: { streak: ["甲", "乙"] }, random: () => 0 });
    cheer.start();
    const said = (from: number) => [0, 1, 2, 3, 4].map((i) => answerAt(cheer, from + i)).at(-1);
    expect(said(20)).toMatchObject({ line: { text: "甲" } });
    expect(said(40)).toMatchObject({ line: { text: "乙" } });
    expect(said(60)).toMatchObject({ line: { text: "甲" } });
  });

  it("正常结束摆庆祝的姿势说一句结束台词，提前结束说另一类", () => {
    const cheer = make({ lines: { done: ["戊"], early: ["己"] } });
    cheer.start();
    clock = 30;
    expect(cheer.finish(false)).toEqual({ pose: "celebrate", line: { kind: "done", index: 0, text: "戊" }, sfx: "done" });
    clock = 60;
    cheer.start();
    clock = 90;
    expect(cheer.finish(true)).toEqual({ pose: "celebrate", line: { kind: "early", index: 0, text: "己" }, sfx: "done" });
  });

  it("暂停时不反应，继续后恢复；结束后也不再反应", () => {
    const cheer = make();
    cheer.start();
    cheer.pause();
    expect(answerAt(cheer, 20)).toBeNull();
    expect(cheer.levelUp()).toBeNull();
    expect(cheer.hold(true)).toBeNull();
    cheer.hold(false);
    cheer.resume();
    expect(answerAt(cheer, 21)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
    cheer.finish(false);
    expect(answerAt(cheer, 22)).toBeNull();
    expect(cheer.levelUp()).toBeNull();
  });

  it("暂停中按住也记下：继续之后仍然安静，松开才恢复", () => {
    const cheer = make();
    cheer.start();
    cheer.pause();
    expect(cheer.hold(true)).toBeNull();
    cheer.resume();
    expect(answerAt(cheer, 20)).toBeNull();
    cheer.hold(false);
    expect(answerAt(cheer, 21)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
  });

  it("再来一次时，连对和连错从头数", () => {
    const cheer = make({ lines: { streak: ["乙"] } });
    cheer.start();
    [20, 21, 22].forEach((t) => answerAt(cheer, t));
    clock = 40;
    cheer.start();
    for (const t of [50, 51]) expect(answerAt(cheer, t)).toEqual({ pose: "thumbs", line: null, sfx: "correct" });
  });
});

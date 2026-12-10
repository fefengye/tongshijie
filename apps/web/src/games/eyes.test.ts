import { describe, expect, it } from "vitest";
import { keyEye, otherEye } from "./eyes";

describe("关键的画面交给哪只眼看", () => {
  it("选了非主视眼，每一轮都交给它", () => {
    for (const eye of ["left", "right"] as const) {
      expect([0, 1, 2, 3, 9, 10].map((round) => keyEye(eye, round))).toEqual(Array(6).fill(eye));
    }
  });

  it("没选时两只眼轮着来，一轮一换", () => {
    expect([0, 1, 2, 3, 4].map((round) => keyEye(null, round))).toEqual(["left", "right", "left", "right", "left"]);
    expect(keyEye(null, -1)).toBe("right");
  });

  it("另一只眼", () => {
    expect(otherEye("left")).toBe("right");
    expect(otherEye("right")).toBe("left");
  });
});

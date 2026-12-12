import { describe, expect, it } from "vitest";
import { declutter } from "./declutter";

describe("declutter", () => {
  it("leaves labels that do not touch anything where they are", () => {
    expect(declutter([{ x: 0, y: 0, w: 30, h: 30 }], [{ x: 100, y: 100, w: 80, h: 20 }])).toEqual([0]);
  });
  it("moves a label down below a pin it sits on", () => {
    const [dy] = declutter([{ x: 0, y: 0, w: 30, h: 30 }], [{ x: 10, y: 20, w: 80, h: 20 }]);
    expect(20 + dy).toBeGreaterThanOrEqual(34);
  });
  it("separates two labels that overlap each other", () => {
    const [a, b] = declutter([], [{ x: 0, y: 0, w: 80, h: 20 }, { x: 20, y: 5, w: 80, h: 20 }]);
    expect(a).toBe(0);
    expect(5 + b).toBeGreaterThanOrEqual(24);
  });
});

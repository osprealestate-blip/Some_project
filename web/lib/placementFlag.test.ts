import { describe, expect, it } from "vitest";
import { placementFlags } from "./placementFlag";

describe("placementFlags", () => {
  it("flags an unplaced building", () => {
    expect(placementFlags({ placed: false, offPlan: false })).toEqual({ positionUnknown: true, likelyOffPlan: false });
  });
  it("adds likely off-plan only when unplaced and off-plan", () => {
    expect(placementFlags({ placed: false, offPlan: true })).toEqual({ positionUnknown: true, likelyOffPlan: true });
  });
  it("never flags a placed building", () => {
    expect(placementFlags({ placed: true, offPlan: true })).toEqual({ positionUnknown: false, likelyOffPlan: false });
  });
});

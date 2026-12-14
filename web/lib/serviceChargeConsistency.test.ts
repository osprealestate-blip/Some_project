import { describe, expect, it } from "vitest";
import { evidenceProfile } from "./evidenceProfile";
import { buyChecklist } from "./buyChecklist";
import { beforeYouSign } from "./beforeYouSign";
import { resolveServiceCharge } from "./serviceCharge";

// A building with a filed charge must never be described as having none, and the reverse, on any block of the page.
const text = (filed: boolean) => {
  const b = filed ? { psf: 20.69, ac_psf: null, budget_year: 2025, assoc_name: "Test OA", source_date: "2026-01-01" } : null;
  const sc = resolveServiceCharge(b, null);
  const ev = evidenceProfile({ serviceCharge: b ? { psf: b.psf, year: b.budget_year } : null, sales12m: 20, rent: { rentLevel: "building", rentCount: 20, communityRent: null, offPlan: false }, geomSource: null, floors: 10, unitCount: 10, completionYear: 2020 });
  const items = buyChecklist({ offPlan: false, sales12m: 20, rentLevel: "building", rentCount: 20, hasCompletionYear: true, serviceChargeKind: sc.kind });
  const sign = beforeYouSign({ summaries: [], serviceCharge: sc, associationName: "Test OA", verdict: null, grossYield: null, rentLevel: null, communityRent: null, offPlan: false, sales12m: 0 });
  return { sc, all: [ev.find((r) => r.id === "service")!.detail, items.find((i) => i.id === "charges")!.why!].join(" "), sign };
};

describe("service charge wording follows whether a filed charge exists", () => {
  it("filed: nowhere says none is held", () => {
    const t = text(true);
    expect(t.sign.serviceCharge.filed).toBe(true);
    expect(t.all).toMatch(/20\.69/);
    expect(t.all).not.toMatch(/no filed|hold no|assumed|not available/i);
  });
  it("not filed: nowhere quotes a filed figure", () => {
    const t = text(false);
    expect(t.sign.serviceCharge.filed).toBe(false);
    expect(t.all).toMatch(/no filed|assumed/i);
    expect(t.all).not.toMatch(/approved budget/i);
  });
});

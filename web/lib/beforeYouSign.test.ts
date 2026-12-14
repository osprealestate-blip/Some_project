import { describe, expect, it } from "vitest";
import { beforeYouSign } from "./beforeYouSign";
import type { Summary } from "./queries";
import type { ServiceCharge } from "./serviceCharge";

const row = (o: Partial<Summary>): Summary => ({ rooms: 1, sale_count_12m: 20, sale_median_psf_12m: 1500, sale_median_price_12m: 1_200_000, sale_median_size_12m: 800, sale_median_psf_prev_12m: null,
  rent_count_12m: 30, rent_median_12m: 90_000, rent_level: "building", gross_yield: 0.075, period_end: "2026-11-27", source_date: "2026-11-27", ...o });
const filed: ServiceCharge = { psf: 20, kind: "building", label: "", year: 2025, acPsf: null };
const assumed: ServiceCharge = { psf: 15, kind: "assumed", label: "", year: null, acPsf: null };
const base = { summaries: [row({}), row({ rooms: -1 })], serviceCharge: filed, associationName: "Test OA", verdict: null, grossYield: 0.075, rentLevel: "building" as const, communityRent: null, offPlan: false, sales12m: 20 };

describe("beforeYouSign", () => {
  it("computes net yield after service charge, upkeep and vacancy", () => {
    const r = beforeYouSign(base);
    // (90000 - 4500 - 16000 - 2400) / 1.2M
    expect(r.netYield.net).toBeCloseTo(67_100 / 1_200_000, 5);
    expect(r.serviceCharge.filed).toBe(true);
    expect(r.netYield.assumedServiceCharge).toBe(false);
    expect(r.confidence.level).toBe("good");
  });
  it("marks an assumed service charge and never calls it filed", () => {
    const r = beforeYouSign({ ...base, serviceCharge: assumed });
    expect(r.serviceCharge.filed).toBe(false);
    expect(r.serviceCharge.association).toBeNull();
    expect(r.netYield.assumedServiceCharge).toBe(true);
  });
  it("shows no yield or rent when there are too few contracts", () => {
    const r = beforeYouSign({ ...base, summaries: [row({ rent_count_12m: 1 }), row({ rooms: -1, rent_count_12m: 1 })], rentLevel: "building" });
    expect(r.netYield.net).toBeNull();
    expect(r.rents.lines).toHaveLength(0);
  });
  it("shows nothing for off-plan buildings", () => {
    const r = beforeYouSign({ ...base, offPlan: true, rentLevel: null });
    expect(r.netYield.net).toBeNull();
    expect(r.netYield.reason).toMatch(/Off-plan/);
  });
  it("needs a typical size, so it does not guess one", () => {
    expect(beforeYouSign({ ...base, summaries: [row({ sale_median_size_12m: null }), row({ rooms: -1 })] }).netYield.net).toBeNull();
  });
});

describe("rent confidence", () => {
  it("is Strong for 15+ tower rents, Limited for project rents even when many, and Low with too few", () => {
    expect(beforeYouSign(base).rentConfidence.label).toBe("Strong");
    const proj = beforeYouSign({ ...base, rentLevel: "project", summaries: [row({ rent_level: "project" }), row({ rooms: -1, rent_level: "project", rent_count_12m: 60 })] });
    expect(proj.rentConfidence.label).toBe("Limited");
    const few = beforeYouSign({ ...base, summaries: [row({ rent_count_12m: 1 }), row({ rooms: -1, rent_count_12m: 1 })] });
    expect(few.rentConfidence.label).toBe("Low");
  });
  it("can differ from sales confidence, and each is labelled by its own count", () => {
    const r = beforeYouSign({ ...base, sales12m: 40, summaries: [row({}), row({ rooms: -1, rent_count_12m: 8 })] });
    expect(r.confidence.label).toBe("Strong");
    expect(r.rentConfidence.label).toBe("Limited");
  });
});

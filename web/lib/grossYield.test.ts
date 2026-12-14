import { describe, expect, it } from "vitest";
import { buildingGrossYield } from "./grossYield";
import { midYield } from "./compare";
import type { Summary } from "./queries";

const row = (o: Partial<Summary>): Summary => ({ rooms: 1, sale_count_12m: 20, sale_median_psf_12m: 1500, sale_median_price_12m: 1_200_000, sale_median_size_12m: 800, sale_median_psf_prev_12m: null,
  rent_count_12m: 30, rent_median_12m: 90_000, rent_level: "building", gross_yield: 0.07, period_end: "2026-11-27", source_date: "2026-11-27", ...o });

describe("buildingGrossYield", () => {
  const rows = [row({ rooms: -1 }), row({ rooms: 0, gross_yield: 0.08 }), row({ rooms: 1, gross_yield: 0.062 }), row({ rooms: 2, gross_yield: 0.065 }), row({ rooms: 3, gross_yield: 0.05 })];
  it("is the true median of per-bedroom yields", () => expect(buildingGrossYield(rows)).toBeCloseTo(0.0635, 6));
  it("is the same figure Compare uses", () => expect(midYield(rows)).toBe(buildingGrossYield(rows)));
  it("is null when the building has no rent figure", () => expect(buildingGrossYield([row({ rooms: -1, rent_median_12m: null }), row({ rooms: 1 })])).toBeNull());
});

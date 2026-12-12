import { describe, expect, it } from "vitest";
import { benchmarkAreaName } from "./communities";
import { yieldCaution } from "./yieldCaution";

describe("yieldCaution", () => {
  it("says nothing for a normal yield or none", () => {
    expect(yieldCaution({ yield: 0.065, sales: 40, rents: 100 })).toBeNull();
    expect(yieldCaution({ yield: null, sales: 1, rents: 0 })).toBeNull();
  });
  it("flags 12% or more, with the few-sales wording when the sample is small", () => {
    expect(yieldCaution({ yield: 0.1773, sales: 5, rents: 264 })).toMatch(/few sales or rents/);
    expect(yieldCaution({ yield: 0.125, sales: 29, rents: 100 })).toMatch(/Unusually high yield\. Check the sales/);
  });
  it("flags 10% to 12% only on a small sample", () => {
    expect(yieldCaution({ yield: 0.11, sales: 4, rents: 50 })).not.toBeNull();
    expect(yieldCaution({ yield: 0.11, sales: 60, rents: 3 })).not.toBeNull();
    expect(yieldCaution({ yield: 0.11, sales: 60, rents: 50 })).toBeNull();
  });
});

describe("benchmarkAreaName", () => {
  it("names the wider official area for Marina buildings only", () => {
    expect(benchmarkAreaName("Dubai Marina", "392")).toBe("Marsa Dubai area");
    expect(benchmarkAreaName("Jumeirah Village Circle (JVC)", "681")).toBe("Jumeirah Village Circle (JVC)");
    expect(benchmarkAreaName("Somewhere", null)).toBe("Somewhere");
  });
});

import { psfCaution } from "./yieldCaution";
describe("psfCaution", () => {
  it("flags 8,000 AED per sq ft and above, nothing below", () => {
    expect(psfCaution(10063)).toMatch(/Very high price per sq ft/);
    expect(psfCaution(7999)).toBeNull();
    expect(psfCaution(null)).toBeNull();
  });
});

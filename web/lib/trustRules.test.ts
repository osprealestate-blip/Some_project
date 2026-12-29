import { describe, expect, it } from "vitest";
import { isUsablePlace } from "./placeNames";
import { buildingChange, changeCaution } from "./stats";
import { areaYieldCaution } from "./yieldCaution";

const school = (name: string, source: string) => isUsablePlace({ category: "school", name, source });

describe("nearest school", () => {
  it("drops the wrong entries the audit found", () => {
    for (const n of ["Belhasa Driving Institute", "宿舍", "Child Learning & Enrichment Medical Centre", "Kinderopvang smallsteps"]) {
      expect(school(n, "osm")).toBe(false);
    }
  });
  it("keeps schools, and trusts the KHDA list", () => {
    expect(school("GEMS Wellington Academy", "osm")).toBe(true);
    expect(school("مدرسة دبي الوطنية", "osm")).toBe(true);
    expect(school("Lycée Français Jean Mermoz", "osm")).toBe(true);
    expect(school("Dar Al Marefa", "khda")).toBe(true);
  });
});

describe("yearly change", () => {
  it("needs five sales", () => {
    expect(buildingChange(5952, 1000, 4)).toBeNull();
    expect(buildingChange(1100, 1000, 5)).toBeCloseTo(0.1);
  });
  it("cautions above 30% either way", () => {
    expect(changeCaution(0.31)).toMatch(/mix/);
    expect(changeCaution(-0.4)).toMatch(/mix/);
    expect(changeCaution(0.3)).toBeNull();
  });
});

describe("area yield", () => {
  it("notes 10% and above", () => {
    expect(areaYieldCaution(0.103)).not.toBeNull();
    expect(areaYieldCaution(0.07)).toBeNull();
  });
});

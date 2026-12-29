import { describe, expect, it } from "vitest";
import { isGenericPlaceName, isUsablePlace, usablePoiSql } from "./placeNames";

describe("isUsablePlace", () => {
  it("drops names that only say the kind of place", () => {
    expect(isGenericPlaceName(" Park ")).toBe(true);
    expect(isUsablePlace({ category: "lifestyle", name: "Park" })).toBe(false);
    expect(isUsablePlace({ category: "school", name: "School" })).toBe(false);
    expect(isUsablePlace({ category: "lifestyle", name: "Marina Walk Park" })).toBe(true);
  });
  it("drops a coding centre filed as a school", () => {
    expect(isUsablePlace({ category: "school", name: "Icademy" })).toBe(false);
    expect(isUsablePlace({ category: "school", name: "Dubai British School" })).toBe(true);
  });
  it("drops jewellers and telehealth from Health, keeps real clinics", () => {
    expect(isUsablePlace({ category: "health", name: "Al Futtaim Jewellery" })).toBe(false);
    expect(isUsablePlace({ category: "health", name: "Gold Souk Jewels" })).toBe(false);
    expect(isUsablePlace({ category: "health", name: "Aster Telehealth" })).toBe(false);
    expect(isUsablePlace({ category: "health", name: "Medcare Medical Centre" })).toBe(true);
    expect(isUsablePlace({ category: "health", name: "Golden Sands Clinic" })).toBe(true);
  });
  it("drops a Dutch childcare row and a school filed as a clinic", () => {
    expect(isUsablePlace({ category: "school", name: "Kinderopvang smallsteps leidsche rijn" })).toBe(false);
    expect(isUsablePlace({ category: "health", name: "Victory Heights Primary School" })).toBe(false);
    expect(isUsablePlace({ category: "school", name: "Victory Heights Primary School" })).toBe(true);
  });
  it("keeps real clinics with a shop word in the name, still drops the shops", () => {
    expect(isUsablePlace({ category: "health", name: "Gold Trust Medical Center" })).toBe(true);
    expect(isUsablePlace({ category: "health", name: "Black Diamond Dental Clinic" })).toBe(true);
    expect(isUsablePlace({ category: "health", name: "Diamond Jewellery Trading" })).toBe(false);
    expect(isUsablePlace({ category: "health", name: "Virtual Medical Clinic" })).toBe(false);
  });
  it("drops a place with a foreign-language daycare name", () => {
    expect(isUsablePlace({ category: "school", name: "Kinderopvang smallsteps leidsche rijn" })).toBe(false);
  });
});

describe("usablePoiSql", () => {
  it("applies the same rules in SQL, with the care-word exception", () => {
    const sql = usablePoiSql("p", 5, 6, 7);
    expect(sql).toContain("kinderopvang");
    expect(sql).toMatch(/gold.*and not p\.name ~\* '\\m\(clinics\?/s);
  });
});

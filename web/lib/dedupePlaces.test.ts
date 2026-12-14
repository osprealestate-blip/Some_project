import { describe, expect, it } from "vitest";
import { dedupePlaces } from "./dedupePlaces";

describe("dedupePlaces", () => {
  it("drops the same name at the same distance, keeps order", () => {
    const r = dedupePlaces([
      { name: "Bus stop", distance_m: 120 },
      { name: "Cafe", distance_m: 150 },
      { name: "bus stop ", distance_m: 123 },
    ]);
    expect(r.map((p) => p.name)).toEqual(["Bus stop", "Cafe"]);
  });
  it("keeps the same name at a different distance", () => {
    expect(dedupePlaces([{ name: "Bus stop", distance_m: 120 }, { name: "Bus stop", distance_m: 400 }])).toHaveLength(2);
  });
});

describe("dedupePlaces, same place held twice", () => {
  it("shows a school, mall or park once, at its nearest distance", () => {
    const r = dedupePlaces([
      { name: "Victory Heights Primary School", distance_m: 1300, category: "school", subcategory: "school" },
      { name: "Victory Heights Primary School", distance_m: 1900, category: "school", subcategory: "school" },
      { name: "The Dubai Mall", distance_m: 900, category: "lifestyle", subcategory: "mall" },
      { name: "Dubai Mall", distance_m: 1400, category: "lifestyle", subcategory: "mall" },
    ]);
    expect(r.map((p) => `${p.name}|${p.distance_m}`)).toEqual(["Victory Heights Primary School|1300", "The Dubai Mall|900"]);
  });
  it("keeps the nearer one even when it comes second", () => {
    const r = dedupePlaces([
      { name: "X School", distance_m: 1900, category: "school", subcategory: "school" },
      { name: "X School", distance_m: 1300, category: "school", subcategory: "school" },
    ]);
    expect(r.map((p) => p.distance_m)).toEqual([1300]);
  });
  it("keeps branches of a chain at different distances", () => {
    expect(dedupePlaces([
      { name: "Spinneys", distance_m: 300, category: "daily_needs", subcategory: "supermarket" },
      { name: "Spinneys", distance_m: 1500, category: "daily_needs", subcategory: "supermarket" },
    ])).toHaveLength(2);
  });
});

describe("dedupePlaces, same school under two spellings", () => {
  it("shows Victory Heights once when one source adds 'Primary' or '- Dubai'", () => {
    const r = dedupePlaces([
      { name: "Victory Heights Primary School", distance_m: 1900, category: "school", subcategory: "school" },
      { name: "Victory Heights School - Dubai", distance_m: 1300, category: "school", subcategory: "school" },
      { name: "Victory Heights", distance_m: 1400, category: "school", subcategory: "school" },
    ]);
    expect(r.map((p) => p.distance_m)).toEqual([1300]);
  });
  it("keeps two different schools", () => {
    expect(dedupePlaces([
      { name: "Dubai British School", distance_m: 900, category: "school", subcategory: "school" },
      { name: "Dubai American Academy", distance_m: 1100, category: "school", subcategory: "school" },
    ])).toHaveLength(2);
  });
});

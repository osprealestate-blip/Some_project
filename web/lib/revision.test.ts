import { describe, expect, it } from "vitest";
import { dateRevision, monthsPast } from "./revision";

describe("dateRevision", () => {
  it("is null with no earlier snapshot or the same date", () => {
    expect(dateRevision({ date: "2027-06-30" }, null)).toBeNull();
    expect(dateRevision({ date: "2027-06-30" }, { date: "2027-06-30", sourceDate: "2026-07-06" })).toBeNull();
    expect(dateRevision({ date: null }, { date: "2027-06-30", sourceDate: "2026-07-06" })).toBeNull();
  });
  it("reports a later or earlier date with the snapshot it came from", () => {
    expect(dateRevision({ date: "2028-03-31" }, { date: "2027-06-30", sourceDate: "2026-07-06" }))
      .toEqual({ earlierDate: "2027-06-30", earlierSourceDate: "2026-07-06", direction: "later" });
    expect(dateRevision({ date: "2027-01-31" }, { date: "2027-06-30", sourceDate: "2026-07-06" })?.direction).toBe("earlier");
  });
});

describe("monthsPast", () => {
  const today = new Date("2026-12-01T00:00:00Z");
  it("counts whole months once the date has passed", () => {
    expect(monthsPast("2026-06-15", today)).toBe(5);
    expect(monthsPast("2026-12-01", today)).toBeNull();
    expect(monthsPast("2027-01-01", today)).toBeNull();
    expect(monthsPast(null, today)).toBeNull();
  });
});

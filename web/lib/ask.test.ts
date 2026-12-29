import { describe, expect, it, vi } from "vitest";
import { describeConditions, encodeConditions, parseConditions } from "./askFilter";
import { areaIn, conditionsIn, nameIn } from "./askParse";
import { pickBuilding, plan, type AskDeps } from "./askPlan";
import { parseFilter } from "./mapFilter";

const NAMES = ["Dubai Marina", "Jumeirah Village Circle (JVC)", "Business Bay", "Downtown Dubai", "Jumeirah Beach Residence (JBR)", "Jumeirah Lake Towers (JLT)"];

describe("reading a question", () => {
  it.each([
    ["2 bed in Dubai Marina under 2 million", { beds: 2, under: 2_000_000 }],
    ["two bedroom below AED 1.5m", { beds: 2, under: 1_500_000 }],
    ["studio under 600k", { beds: 0, under: 600_000 }],
    ["1br for rent under 100,000", { beds: 1, rentUnder: 100_000 }],
    ["yield over 7% near a metro", { yield: 7, near: "metro" }],
    ["7%+ yield", { yield: 7 }],
    ["3 bed near a school", { beds: 3, near: "school" }],
  ])("%s", (q, want) => expect(conditionsIn(q)).toEqual(want));

  it("does not take a distance or a unit number for a price", () => {
    expect(conditionsIn("within 2 km of the metro").under).toBeUndefined();
    expect(conditionsIn("show me 23 marina")).toEqual({});
  });
  it("finds areas by short name", () => {
    expect(areaIn("apartments in JBR", NAMES).names).toEqual(["Jumeirah Beach Residence (JBR)"]);
    expect(areaIn("price in the marina", NAMES).names).toEqual(["Dubai Marina"]);
    expect(areaIn("rent in jlt", NAMES).names).toEqual(["Jumeirah Lake Towers (JLT)"]);
  });
  it("keeps 'tower' as part of a building's name", () => expect(nameIn("Show me Princess Tower")).toBe("princess tower"));
});

describe("combined filter in the URL", () => {
  it("round-trips and rejects nonsense", () => {
    const c = { master: "dubai-marina", beds: 2, under: 2_000_000 };
    expect(parseConditions(encodeConditions(c))).toEqual(c);
    expect(parseFilter("q:" + encodeConditions(c))?.type).toBe("q");
    expect(parseFilter("q:beds=99;master='; drop")).toBeNull();
    expect(describeConditions(c, "Dubai Marina")).toBe("Dubai Marina · 2-bed sold under AED 2M");
  });
});

const tower = { slug: "princess-tower", name: "Princess Tower", community: "Dubai Marina" };
const deps = (over: Partial<AskDeps> = {}): AskDeps => ({
  index: async () => ({ rows: NAMES.map((name) => ({ name, slug: "x", buildings: 3, placed: 3, sales: 100, psf: 2000, rent: 100000, yield: 0.06, yoy: null, handChecked: true })), periodEnd: "2026-11-26", figures: true }),
  findBuildings: async (n) => (n.includes("princess") ? [tower, { slug: "dusit", name: "Dusit Princess Rijas", community: "Deira" }] : []),
  building: async () => ({ ...tower, placed: true, approx: false, psf: 1500, sales: 200, rent: 101000, rentCount: 415, yield: 0.07, periodEnd: "2026-11-26" }),
  charge: async () => null,
  matches: async () => ({ area: "Dubai Marina", slugs: ["a", "b"], unplaced: 1, periodEnd: "2026-11-26" }),
  ...over,
});

describe("planning the move", () => {
  it("opens a building named in full, not a look-alike", async () => {
    expect((await plan("Show me Princess Tower", null, deps())).move).toEqual({ type: "building", slug: "princess-tower" });
  });
  it("asks which one when a name fits several", () => {
    expect(pickBuilding("marina gate", [{ slug: "1", name: "Marina Gate 1", community: null }, { slug: "2", name: "Marina Gate 2", community: null }]).some).toHaveLength(2);
  });
  it("filters by several things and says they are past sales", async () => {
    const r = await plan("2 bed in Dubai Marina under 2 million", null, deps());
    expect(r.move).toEqual({ type: "filter", f: "q:master=dubai-marina;beds=2;under=2000000" });
    expect(r.answer.text).toMatch(/2 buildings.*not homes for sale.*1 more/);
    expect(r.answer.sources[0]).toMatch(/26 Nov 2026/);
  });
  it("does not move the map when nothing matches", async () => {
    const r = await plan("studio under 100k in business bay", null, deps({ matches: async () => ({ area: "Business Bay", slugs: [], unplaced: 0, periodEnd: null }) }));
    expect(r.move).toBeUndefined();
  });
  it("answers about the open building", async () => {
    const r = await plan("what about rent?", "princess-tower", deps());
    expect(r.answer.text).toMatch(/Princess Tower: median rent/);
  });
  it("refuses advice and personal data without looking anything up", async () => {
    const find = vi.fn(async () => []);
    for (const q of ["Will prices rise in JVC?", "who owns unit 5 in princess tower", "is Dubai Marina safe"]) {
      const r = await plan(q, null, deps({ findBuildings: find }));
      expect(r.move).toBeUndefined();
      expect(r.answer.intent).toMatch(/^refuse/);
    }
    expect(find).not.toHaveBeenCalled();
  });
});

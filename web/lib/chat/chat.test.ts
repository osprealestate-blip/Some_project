import { beforeEach, describe, expect, it } from "vitest";
import { buildAnswer, type Ctx } from "./answer";
import { classify, communitiesIn } from "./intent";
import { allow, resetLimits } from "./rateLimit";
import { TEST_SET } from "./testSet";
import type { IndexRow } from "../masterCommunities";

const row = (name: string, o: Partial<IndexRow> = {}): IndexRow => ({ name, slug: name.toLowerCase().replace(/[^a-z]+/g, "-"), buildings: 100, placed: 90, sales: 400, psf: 1800, rent: 95000, yield: 0.065, yoy: 0.08, handChecked: false, ...o });
const NAMES = ["Dubai Marina", "Jumeirah Village Circle (JVC)", "Business Bay", "Downtown Dubai", "Dubai Hills Estate", "Jumeirah Lake Towers (JLT)", "Empty Place"];
const rows = NAMES.map((n) => (n === "Empty Place" ? row(n, { psf: null, rent: null, yield: null, sales: 0, yoy: null }) : row(n)));
const ctxFor = (q: string): Ctx => ({ rows, periodEnd: "2026-10-31", figures: true, communities: communitiesIn(q, NAMES) });

describe("community names in a question", () => {
  it("finds full names, short names and names without Dubai", () => {
    expect(communitiesIn("price in JVC", NAMES)).toEqual(["Jumeirah Village Circle (JVC)"]);
    expect(communitiesIn("rent in marina please", NAMES)).toEqual(["Dubai Marina"]);
    expect(communitiesIn("Compare Dubai Marina and Business Bay", NAMES)).toEqual(["Dubai Marina", "Business Bay"]);
    expect(communitiesIn("what is jlt like", NAMES)).toEqual(["Jumeirah Lake Towers (JLT)"]);
    expect(communitiesIn("what is the capital of France", NAMES)).toEqual([]);
  });
});

describe("the common-question test set (prepared answers)", () => {
  for (const t of TEST_SET) {
    it(`${t.group}: ${t.q}`, () => {
      const n = communitiesIn(t.q, NAMES).length;
      if (t.communities != null) expect(n).toBe(t.communities);
      expect(classify(t.q, n)).toBe(t.intent);
    });
  }
});

describe("answers", () => {
  it("every answer that shows a figure names its source and date", () => {
    for (const t of TEST_SET.filter((x) => !x.group.startsWith("safety"))) {
      const a = buildAnswer(classify(t.q, communitiesIn(t.q, NAMES).length), ctxFor(t.q));
      const showsFigure = /\d/.test(a.text + (a.rows ?? []).map((r) => r.value).join(" ")) && !["golden_visa", "fees_mortgage", "rent_increase"].includes(a.intent);
      if (showsFigure) expect(a.sources.length, t.q).toBeGreaterThan(0);
      if (a.rows?.length) expect(a.sources.join(" "), t.q).toMatch(/Dubai Land Department/);
    }
  });
  it("shows the sale source with the period end date", () => {
    const a = buildAnswer("price", ctxFor("price in JVC"));
    expect(a.text).toMatch(/AED/);
    expect(a.sources[0]).toContain("31 Oct 2026");
  });
  it("says so instead of inventing a figure", () => {
    const a = buildAnswer("price", ctxFor("price in empty place"));
    expect(a.text).toMatch(/do not have/);
    expect(a.text).not.toMatch(/AED \d/);
  });
  it("asks which area when none is named", () => {
    const a = buildAnswer("rent", { rows, periodEnd: null, figures: true, communities: [] });
    expect(a.text).toMatch(/Which area/);
  });
  it("refuses forecasts, personal data and sensitive questions without figures or advice", () => {
    for (const i of ["refuse_advice", "refuse_personal", "refuse_sensitive"] as const) {
      const a = buildAnswer(i, ctxFor(""));
      expect(a.text).toMatch(/can't|don't/);
      expect(a.rows).toBeUndefined();
    }
  });
  it("rent or buy gives figures but no verdict", () => {
    const a = buildAnswer("rent_vs_buy", ctxFor("rent or buy in marina"));
    expect(a.text).toMatch(/don't say which is better/);
    expect(a.estimate).toBe(true);
  });
  it("never uses forecast or verdict words", () => {
    for (const t of TEST_SET) {
      const a = buildAnswer(classify(t.q, communitiesIn(t.q, NAMES).length), ctxFor(t.q));
      const all = `${a.text} ${(a.rows ?? []).map((r) => r.label + r.value).join(" ")}`.toLowerCase();
      expect(all, t.q).not.toMatch(/will rise|will fall|guaranteed|you should buy|great investment|best investment/);
    }
  });
  it("visa answer points to the official page and gives no legal advice", () => {
    const a = buildAnswer("golden_visa", ctxFor(""));
    expect(a.links.some((l) => l.external && l.href.includes("u.ae"))).toBe(true);
    expect(a.text).toMatch(/legal advice/);
  });
});

describe("rate limit", () => {
  beforeEach(() => resetLimits());
  it("stops a visitor after the per-minute cap and lets them back later", () => {
    const lim = { perMinute: 3, perDay: 10 };
    for (let i = 0; i < 3; i++) expect(allow("a", lim, 1000 + i).ok).toBe(true);
    expect(allow("a", lim, 1100).ok).toBe(false);
    expect(allow("b", lim, 1100).ok).toBe(true);
    expect(allow("a", lim, 62_000).ok).toBe(true);
  });
  it("stops at the daily cap", () => {
    const lim = { perMinute: 100, perDay: 2 };
    expect(allow("c", lim, 0).ok).toBe(true);
    expect(allow("c", lim, 1).ok).toBe(true);
    expect(allow("c", lim, 2).ok).toBe(false);
  });
});

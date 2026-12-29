/** Turns a question into one map move and a short answer. The database is passed in, so the rules are tested on their own.
 *  Order matters: refusals first, then Back/Clear, then filters, then a named building, then an area, then the prepared
 *  answers of lib/chat. Two buildings that both fit a name lead to a choice, never a guess. */
import { describeConditions, encodeConditions } from "./askFilter";
import type { Matches } from "./askQueries";
import { areaIn, compareNames, conditionsIn, isBack, isClear, nameIn, parseMetric } from "./askParse";
import { buildAnswer, STARTER_CHIPS, type Answer, type BuildingCharge, type Ctx } from "./chat/answer";
import { classify, normalise, type Intent } from "./chat/intent";
import { aed, count, day, pct, psf as fmtPsf } from "./format";
import { masterSlug, type IndexRow } from "./masterCommunities";
import { SOURCES } from "./sources";

/** The only things a question can do to the map. */
export type Move =
  | { type: "building"; slug: string }
  | { type: "filter"; f: string }
  | { type: "metric"; m: "psf" | "yield" | "sales" | "change" }
  | { type: "compare"; slugs: string[] }
  | { type: "back" }
  | { type: "clear" };

export type Choice = { slug: string; name: string; community: string | null };
export type AskResult = { answer: Answer; move?: Move; choices?: Choice[] };

export type BuildingFacts = {
  slug: string; name: string; community: string | null; placed: boolean; approx: boolean;
  psf: number | null; sales: number; rent: number | null; rentCount: number; yield: number | null; periodEnd: string | null;
};

export type AskDeps = {
  index: () => Promise<{ rows: IndexRow[]; periodEnd: string | null; figures: boolean }>;
  findBuildings: (name: string) => Promise<Choice[]>;
  building: (slug: string) => Promise<BuildingFacts | null>;
  charge: (slug: string) => Promise<BuildingCharge | null>;
  matches: (conditions: string) => Promise<Matches>;
};

const plain = (s: string) => normalise(s).replace(/\./g, "").replace(/\s+/g, " ").trim();
const to = (d: string | null) => (d ? ` to ${day(d)}` : "");
const say = (text: string, extra: Partial<Answer> = {}): Answer => ({ intent: "unknown", text, sources: [], links: [], chips: [], ...extra });

/** The one building a name means, or the candidates. An exact name wins; otherwise a single hit that holds every word. */
export function pickBuilding(name: string, hits: readonly Choice[]): { one?: Choice; some?: Choice[] } {
  const want = plain(name);
  if (!want || !hits.length) return {};
  const exact = hits.filter((h) => plain(h.name) === want);
  if (exact.length === 1) return { one: exact[0] };
  const holds = hits.filter((h) => want.split(" ").every((w) => plain(h.name).split(" ").includes(w)));
  if (!exact.length && holds.length === 1) return { one: holds[0] };
  return { some: (exact.length ? exact : holds.length ? holds : [...hits]).slice(0, 4) };
}

function buildingAnswer(intent: Intent, b: BuildingFacts): Answer {
  const link = [{ label: `${b.name} page`, href: `/building/${b.slug}` }];
  const sales = `${SOURCES.dldSales}, 12 months${to(b.periodEnd)}`, rents = `${SOURCES.dldRents}, 12 months${to(b.periodEnd)}`;
  const where = !b.placed ? " Its position on the map is not confirmed, so the map does not move." : b.approx ? " Its position on the map is approximate." : "";
  const base = { intent, links: link, chips: ["What about rent?", "Gross yield", "Service charge"] };
  if (intent === "rent") {
    return b.rent == null
      ? { ...base, text: `We have no rent figure for ${b.name}. I won't guess one.${where}`, sources: [rents] }
      : { ...base, text: `${b.name}: median rent ${aed(b.rent)} a year${b.rentCount ? ` from ${count(b.rentCount)} rent contracts` : " (estimated from the wider project or area)"}.${where}`, sources: [rents] };
  }
  if (intent === "yield") {
    return b.yield == null
      ? { ...base, text: `We have no gross yield for ${b.name}. I won't guess one.${where}`, sources: [sales, rents] }
      : { ...base, text: `${b.name}: gross yield about ${pct(b.yield)}, before charges and costs.${where}`, sources: [sales, rents], estimate: true };
  }
  const rows = [
    ...(b.psf != null ? [{ label: "Median price per sq ft", value: fmtPsf(b.psf) }] : []),
    { label: "Sales, 12 months", value: count(b.sales) },
    ...(b.rent != null ? [{ label: "Median rent per year", value: aed(b.rent) }] : []),
  ];
  return { ...base, text: `${b.name}${b.community ? `, ${b.community}` : ""}.${where}`, rows, sources: b.rent != null ? [sales, rents] : [sales] };
}

function noCharge(b: BuildingFacts): Answer {
  return say(`We have no approved service charge for ${b.name} in the Dubai Land Department data. I won't guess one.`, { intent: "service_charge", sources: [SOURCES.dldServiceCharges], links: [{ label: `${b.name} page`, href: `/building/${b.slug}` }] });
}

function filterAnswer(m: Matches, conditions: ReturnType<typeof conditionsIn>): Answer {
  const what = describeConditions(conditions, m.area ?? undefined);
  const n = m.slugs.length;
  const basis = conditions.under !== undefined || conditions.rentUnder !== undefined ? " These are typical (median) figures for past deals, not homes for sale today." : "";
  const unplaced = m.unplaced ? ` ${count(m.unplaced)} more match but have no map position.` : "";
  return say(n ? `${count(n)} building${n === 1 ? "" : "s"} on the map: ${what}.${basis}${unplaced}` : `No buildings on the map match: ${what}.${unplaced} Try a higher budget or fewer conditions.`, {
    sources: [`${SOURCES.dldSales}${conditions.rentUnder !== undefined || conditions.yield !== undefined ? `; ${SOURCES.dldRents}` : ""}, 12 months${to(m.periodEnd)}`, ...(conditions.near ? ["Places: KHDA, DHA and OpenStreetMap; straight-line distance"] : [])],
    links: [{ label: "Browse buildings", href: "/buildings" }],
    estimate: conditions.yield !== undefined,
  });
}

/** Questions that need no data about a place. */
const NO_PLACE = new Set<Intent>(["refuse_personal", "refuse_advice", "refuse_sensitive", "golden_visa", "fees_mortgage", "rent_increase"]);

export async function plan(q: string, open: string | null, deps: AskDeps): Promise<AskResult> {
  if (isBack(q)) return { answer: say("Back to the earlier view."), move: { type: "back" } };
  if (isClear(q)) return { answer: say("Showing all buildings."), move: { type: "clear" } };

  const idx = await deps.index();
  const names = idx.rows.map((r) => r.name);
  const area = areaIn(q, names);
  let intent = classify(q, area.names.length);
  const ctx: Ctx = { rows: idx.rows, periodEnd: idx.periodEnd, figures: idx.figures, communities: area.names };
  if (NO_PLACE.has(intent)) return { answer: buildAnswer(intent, ctx) };

  // Two named buildings side by side.
  const pair = compareNames(q);
  if (pair && area.names.length < 2) {
    const [a, b] = await Promise.all(pair.map(async (n) => pickBuilding(n, await deps.findBuildings(n))));
    if (a.one && b.one) {
      return { answer: say(`Comparing ${a.one.name} and ${b.one.name}. The figures are in the compare tray at the bottom of the map.`, { links: [{ label: "Open the comparison", href: `/compare?ids=${a.one.slug},${b.one.slug}` }] }), move: { type: "compare", slugs: [a.one.slug, b.one.slug] } };
    }
    const unsure = [...(a.one ? [] : a.some ?? []), ...(b.one ? [] : b.some ?? [])];
    if (unsure.length) return { answer: say("Which building do you mean? Pick one, then ask to compare again."), choices: unsure };
  }

  const areaRow = area.names.length === 1 ? idx.rows.find((r) => r.name === area.names[0]) : undefined;
  const conditions = conditionsIn(q, areaRow ? masterSlug(areaRow.name) : undefined);
  const asksToFilter = conditions.beds !== undefined || conditions.under !== undefined || conditions.rentUnder !== undefined || conditions.yield !== undefined || conditions.near !== undefined;
  // "Is 1.2m fair for a 1 bed" and "what is the rent for a 2 bed" are questions, not searches.
  if (asksToFilter && intent !== "fair_price") {
    const f = encodeConditions(conditions);
    const m = await deps.matches(f);
    return { answer: filterAnswer(m, conditions), move: m.slugs.length ? { type: "filter", f: `q:${f}` } : undefined };
  }

  const metric = parseMetric(q);
  if (metric && !area.names.length) {
    const label = { psf: "price per sq ft", yield: "gross yield", sales: "number of sales", change: "change on a year earlier" }[metric];
    return { answer: say(`The map is now coloured by ${label}.`, { sources: [`${SOURCES.dldSales}, 12 months${to(idx.periodEnd)}`] }), move: { type: "metric", m: metric } };
  }

  // A named building: searched with the whole question's name words, so "Marina Gate" is not read as the Marina.
  const name = nameIn(q);
  const areaOnly = area.names.length > 0 && !nameIn(area.rest);
  if (name && !areaOnly) {
    const found = pickBuilding(name, await deps.findBuildings(name));
    if (found.one) {
      const b = await deps.building(found.one.slug);
      if (b) {
        if (intent === "service_charge") { ctx.building = b; ctx.communities = []; ctx.charge = await deps.charge(b.slug); }
        const answer = intent !== "service_charge" ? buildingAnswer(intent, b) : ctx.charge ? buildAnswer(intent, ctx) : noCharge(b);
        return { answer, move: b.placed ? { type: "building", slug: b.slug } : undefined };
      }
    }
    if (found.some) return { answer: say("Which building do you mean?"), choices: found.some };
  }

  if (areaRow) {
    const f = `master:${masterSlug(areaRow.name)}`;
    if (intent === "unknown") intent = "area_guide";
    return { answer: buildAnswer(intent, { ...ctx, communities: [areaRow.name] }), move: intent === "compare" ? undefined : { type: "filter", f } };
  }

  // No place named: the question is about the building already open ("what about rent?").
  if (open && !area.names.length && !name) {
    const b = await deps.building(open);
    if (b) {
      if (intent === "service_charge") { ctx.building = b; ctx.charge = await deps.charge(b.slug); return { answer: ctx.charge ? buildAnswer(intent, ctx) : noCharge(b) }; }
      return { answer: buildingAnswer(intent, b) };
    }
  }

  if (intent === "area_guide" || intent === "unknown") {
    return { answer: say("I could not find that building or area. Try its full name, or a search like \"2 bed in Dubai Marina under 2 million\".", { chips: STARTER_CHIPS.slice(0, 3) }) };
  }
  return { answer: buildAnswer(intent, ctx) };
}

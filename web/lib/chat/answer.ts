/** Prepared-answer chat, step 2: turn a classified question and the figures we hold into a short answer.
 *  Every figure carries its source and date. Where there is no figure we say so. No forecast, no verdict, no personal data. */
import { DISCLAIMER, SOURCES } from "../sources";
import { aed, count, day, pct, psf as fmtPsf } from "../format";
import { BANDS } from "../rentIncrease";
import { GOLDEN_VISA_CONFIG } from "../../config/goldenVisa";
import { DEFAULT_COST_CONFIG } from "../../config/costs";
import { OFFICIAL_LINKS } from "../buyChecklist";
import { masterSlug, type IndexRow } from "../masterCommunities";
import type { Intent } from "./intent";

export type ChatLink = { label: string; href: string; external?: boolean };
export type Answer = {
  intent: Intent;
  /** One to three short sentences. */
  text: string;
  /** Label and value pairs shown under the text. */
  rows?: { label: string; value: string }[];
  /** Source and date lines, one per kind of figure shown. */
  sources: string[];
  links: ChatLink[];
  estimate?: boolean;
  /** Follow-up questions to tap. */
  chips: string[];
};

export type BuildingHit = { slug: string; name: string; community: string | null; psf: number | null };
export type BuildingCharge = { psf: number; budget_year: number; assoc_name: string; source_date: string };
export type Ctx = {
  rows: IndexRow[];
  periodEnd: string | null;
  figures: boolean;
  communities: string[];
  building?: BuildingHit | null;
  charge?: BuildingCharge | null;
};

export const STARTER_CHIPS = [
  "Price per sq ft in Dubai Marina",
  "Rent in JVC",
  "Compare Dubai Marina and Business Bay",
  "Gross yield in Business Bay",
  "How does the golden visa work?",
  "What are the fees when buying?",
  "How much can my landlord raise the rent?",
  "Rent or buy in Dubai Marina?",
];

const limitsLine = "I can only answer from our Dubai property data, with its source and date.";
const to = (d: string | null) => (d ? ` to ${day(d)}` : "");
const salesSrc = (c: Ctx) => `${SOURCES.dldSales}, 12 months${to(c.periodEnd)}`;
const rentSrc = (c: Ctx) => `${SOURCES.dldRents}, 12 months${to(c.periodEnd)}`;
const communityLink = (r: IndexRow): ChatLink => ({ label: `${r.name} page`, href: `/community/${masterSlug(r.name)}` });
const official = (id: string): ChatLink => {
  const o = OFFICIAL_LINKS.find((x) => x.id === id)!;
  return { label: o.label, href: o.url, external: true };
};

function chipsFor(r: IndexRow | undefined, skip: string): string[] {
  const n = r ? (r.name.replace(/\([^)]*\)/g, "").trim()) : "Dubai Marina";
  return [`Price per sq ft in ${n}`, `Rent in ${n}`, `Gross yield in ${n}`, `Rent or buy in ${n}?`].filter((c) => !c.toLowerCase().startsWith(skip));
}

const askWhich = (intent: Intent): Answer => ({
  intent,
  text: "Which area or building do you mean? Name it, for example Dubai Marina, JVC or Business Bay.",
  sources: [], links: [{ label: "Browse communities", href: "/communities" }, { label: "Search the map", href: "/map" }],
  chips: ["Price per sq ft in Dubai Marina", "Rent in JVC", "Gross yield in Business Bay"],
});

const noFigures = (intent: Intent, r: IndexRow, what: string, c: Ctx): Answer => ({
  intent,
  text: `We do not have a ${what} for ${r.name} yet${c.figures ? ": too few sales or rent contracts could be counted in the last 12 months" : ": community figures are not computed on this database yet"}. I won't guess one.`,
  sources: [salesSrc(c)], links: [communityLink(r)], chips: chipsFor(r, ""),
});

const rowFor = (c: Ctx, i = 0) => c.rows.find((r) => r.name === c.communities[i]);

export function buildAnswer(intent: Intent, c: Ctx): Answer {
  const r = rowFor(c);
  const sources = (...s: string[]) => s;
  switch (intent) {
    case "refuse_personal":
      return { intent, text: "I can't help with owner, tenant or contact details. We hold no personal data, only market figures.", sources: [], links: [], chips: STARTER_CHIPS.slice(0, 3) };
    case "refuse_advice":
      return {
        intent, text: "I can't predict prices or say whether something is a good investment. I can show what was actually paid and rented, with source and date, so you can judge.",
        sources: [], links: [{ label: "Compare communities", href: "/communities/compare" }, { label: "Fair-price checker", href: "/tools/fair-price" }], chips: STARTER_CHIPS.slice(0, 3),
      };
    case "refuse_sensitive":
      return { intent, text: "I don't answer about nationalities, safety or security. I can show prices, rents, facilities and nearby places from open data.", sources: [], links: [], chips: STARTER_CHIPS.slice(0, 3) };
    case "golden_visa":
      return {
        intent,
        text: `The UAE government's page describes a 10-year Golden Visa for property investors, with a minimum property value of AED ${GOLDEN_VISA_CONFIG.thresholdAed.toLocaleString("en-US")}. Rules change, so check the official page. I don't give legal advice.`,
        sources: [`${GOLDEN_VISA_CONFIG.officialSourceName}. ${GOLDEN_VISA_CONFIG.disclaimer}`],
        links: [{ label: GOLDEN_VISA_CONFIG.officialSourceName, href: GOLDEN_VISA_CONFIG.officialSourceUrl, external: true }, { label: "Find a building", href: "/map" }],
        chips: ["What are the fees when buying?", "Rent or buy in Dubai Marina?"],
      };
    case "fees_mortgage":
      return {
        intent,
        text: `Our monthly-cost calculator assumes a ${DEFAULT_COST_CONFIG.dldTransferFeePct}% Dubai Land Department transfer fee, a ${DEFAULT_COST_CONFIG.downPaymentPct}% down payment and ${DEFAULT_COST_CONFIG.mortgageRatePct}% interest over ${DEFAULT_COST_CONFIG.termYears} years. These are planning assumptions, not quotes. Confirm fees and mortgage rules with the Dubai Land Department and your bank.`,
        sources: ["Planning assumptions in our cost calculator, not official rates"],
        links: [{ label: "Buying costs and checklist", href: "/buy" }, official("dld"), official("rest")], chips: ["How does the golden visa work?", "Rent or buy in Dubai Marina?"],
      };
    case "rent_increase":
      return {
        intent,
        text: "Under Dubai Decree No. 43 of 2013 the allowed increase depends on how far your rent is below the average for similar units: " + BANDS.map((b) => b.text.toLowerCase()).join("; ") + ". The official RERA rental index decides disputes. Our calculator gives an estimate.",
        sources: [`${SOURCES.dldRents} for the estimate; rule: Decree No. 43 of 2013`], links: [{ label: "Rent increase calculator", href: "/tools/rent-increase" }, official("dld")], estimate: true, chips: ["Rent in Dubai Marina", "Rent or buy in JVC?"],
      };
    case "fair_price":
      return { intent, text: "Use the fair-price checker: it compares an asking price with real sales of similar flats in the same building or area.", sources: [salesSrc(c)], links: [{ label: "Fair-price checker", href: "/tools/fair-price" }], estimate: true, chips: STARTER_CHIPS.slice(0, 3) };
    case "service_charge": {
      if (c.charge && c.building) {
        const ch = c.charge;
        return {
          intent, text: `${c.building.name}: ${aed(ch.psf)} per sq ft per year for ${ch.budget_year}, set by ${ch.assoc_name}.`,
          sources: [`${SOURCES.dldServiceCharges}, source date ${day(ch.source_date)}`], links: [{ label: `${c.building.name} page`, href: `/building/${c.building.slug}` }], chips: ["Price per sq ft in Dubai Marina"],
        };
      }
      return {
        intent, text: "Service charges differ building by building. We show the approved figure on a building page where the Dubai Land Department data has one, and say so when it does not. Name a building and I'll look.",
        sources: [SOURCES.dldServiceCharges], links: [{ label: "Search a building", href: "/map" }, official("dld")], chips: ["Price per sq ft in Dubai Marina"],
      };
    }
    case "handover": {
      return {
        intent,
        text: "Handover dates and payment plans come from the developer's contract, not from our data. We list off-plan and under-construction projects with the planned dates in the open data, and say when a date is blank or out of date.",
        sources: ["Dubai Land Department project records, see the page for the as-of date"],
        links: [{ label: "Off-plan projects", href: "/off-plan" }, ...(r ? [communityLink(r)] : []), official("dld")], chips: ["Price per sq ft in Dubai Marina"],
      };
    }
    case "area_guide": {
      if (c.building) {
        const b = c.building;
        return { intent, text: `${b.name}${b.community ? ` (${b.community})` : ""}. Its page shows prices, rents, facilities and nearby places from open data, each with its source.`, rows: b.psf != null ? [{ label: "Median price per sq ft", value: fmtPsf(b.psf) }] : undefined, sources: b.psf != null ? [salesSrc(c)] : [], links: [{ label: `${b.name} page`, href: `/building/${b.slug}` }], chips: ["Rent in Dubai Marina"] };
      }
      if (!r) return askWhich(intent);
      const rows = [
        { label: "Buildings listed", value: count(r.buildings) },
        ...(r.psf != null ? [{ label: "Median price per sq ft", value: fmtPsf(r.psf) }] : []),
        ...(r.rent != null ? [{ label: "Median rent per year", value: aed(r.rent) }] : []),
      ];
      return { intent, text: `${r.name}: the page lists its buildings, prices, rents, schools, metro and other facilities, with source and date for each.`, rows, sources: r.psf != null ? sources(salesSrc(c)) : [], links: [communityLink(r)], chips: chipsFor(r, "") };
    }
    case "price": {
      if (c.building) {
        const b = c.building;
        if (b.psf == null) return { intent, text: `We do not have enough recent sales to show a price per sq ft for ${b.name}. I won't guess one.`, sources: [salesSrc(c)], links: [{ label: `${b.name} page`, href: `/building/${b.slug}` }], chips: STARTER_CHIPS.slice(0, 3) };
        return { intent, text: `${b.name}: median price per sq ft ${fmtPsf(b.psf)}.`, sources: [salesSrc(c)], links: [{ label: `${b.name} page`, href: `/building/${b.slug}` }], chips: STARTER_CHIPS.slice(0, 3) };
      }
      if (!r) return askWhich(intent);
      if (r.psf == null) return noFigures(intent, r, "price per sq ft", c);
      return {
        intent, text: `${r.name}: median price per sq ft ${fmtPsf(r.psf)} across ${count(r.sales)} apartment sales in the last 12 months${r.yoy != null ? `; ${pct(r.yoy, 1, true)} on the year before` : ""}.`,
        sources: [salesSrc(c)], links: [communityLink(r)], chips: chipsFor(r, "price"),
      };
    }
    case "rent": {
      if (!r) return askWhich(intent);
      if (r.rent == null) return noFigures(intent, r, "rent figure", c);
      return { intent, text: `${r.name}: median rent ${aed(r.rent)} a year across the rent contracts we could tie to its buildings.`, sources: [rentSrc(c)], links: [communityLink(r)], chips: chipsFor(r, "rent in") };
    }
    case "yield": {
      if (!r) return askWhich(intent);
      if (r.yield == null) return noFigures(intent, r, "gross yield", c);
      return {
        intent, text: `${r.name}: gross yield about ${pct(r.yield)} (annual rent over sale price, before charges and costs). It describes the past 12 months, not the future.`,
        sources: [salesSrc(c), rentSrc(c)], links: [communityLink(r)], estimate: true, chips: chipsFor(r, "gross yield"),
      };
    }
    case "activity": {
      if (!r) return askWhich(intent);
      return { intent, text: `${r.name}: ${count(r.sales)} apartment sales counted in the last 12 months.`, sources: [salesSrc(c)], links: [communityLink(r)], chips: chipsFor(r, "") };
    }
    case "rent_vs_buy": {
      if (!r) return askWhich(intent);
      const rows = [
        ...(r.psf != null ? [{ label: "Median price per sq ft", value: fmtPsf(r.psf) }] : []),
        ...(r.rent != null ? [{ label: "Median rent per year", value: aed(r.rent) }] : []),
        ...(r.yield != null ? [{ label: "Gross yield", value: pct(r.yield) }] : []),
      ];
      return {
        intent, text: `${r.name}: here are the figures side by side. I don't say which is better, as that depends on your plans, savings and costs. Each building page has a rent-versus-buy table.`,
        rows, sources: [salesSrc(c), rentSrc(c)], links: [communityLink(r), { label: "Buying costs", href: "/buy" }], estimate: true, chips: chipsFor(r, "rent or buy"),
      };
    }
    case "compare": {
      const a = rowFor(c, 0), b = rowFor(c, 1);
      if (!a || !b) return { intent, text: "Name two areas to compare, for example Dubai Marina and Business Bay, or open the compare page to pick buildings.", sources: [], links: [{ label: "Compare buildings", href: "/compare" }, { label: "Compare communities", href: "/communities/compare" }], chips: ["Compare Dubai Marina and Business Bay"] };
      const f = (v: string | null) => v ?? "not available";
      const rows = [
        { label: `${a.name} price per sq ft`, value: f(a.psf != null ? fmtPsf(a.psf) : null) },
        { label: `${b.name} price per sq ft`, value: f(b.psf != null ? fmtPsf(b.psf) : null) },
        { label: `${a.name} rent per year`, value: f(a.rent != null ? aed(a.rent) : null) },
        { label: `${b.name} rent per year`, value: f(b.rent != null ? aed(b.rent) : null) },
        { label: `${a.name} gross yield`, value: f(a.yield != null ? pct(a.yield) : null) },
        { label: `${b.name} gross yield`, value: f(b.yield != null ? pct(b.yield) : null) },
      ];
      return { intent, text: `${a.name} and ${b.name}, side by side. This is description, not a recommendation.`, rows, sources: [salesSrc(c), rentSrc(c)], links: [communityLink(a), communityLink(b)], estimate: true, chips: chipsFor(a, "") };
    }
    default:
      return { intent: "unknown", text: `I can't answer that here. ${limitsLine} Try one of these.`, sources: [], links: [{ label: "Search the map", href: "/map" }], chips: STARTER_CHIPS };
  }
}

/** Shown under any answer that carries an estimate. */
export const ESTIMATE_NOTE = DISCLAIMER;

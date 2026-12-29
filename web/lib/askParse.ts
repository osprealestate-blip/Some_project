/** Reads a typed question into the things the map can do. Pure text rules: no model, no database, no cost.
 *  It only picks from a fixed list of moves; every number shown afterwards comes from our database. */
import type { Conditions } from "./askFilter";
import { communitiesIn, normalise } from "./chat/intent";
import type { FacilityId } from "./facilities";
import { facilityIntent } from "./mapFilter";

/** Short names people type that the community's own name does not contain. Used only where that community exists. */
const ALIASES: [RegExp, string][] = [
  [/ jbr /, "Jumeirah Beach Residence (JBR)"], [/ jvc /, "Jumeirah Village Circle (JVC)"], [/ jvt /, "Jumeirah Village Triangle (JVT)"],
  [/ jlt /, "Jumeirah Lake Towers (JLT)"], [/ downtown /, "Downtown Dubai"], [/ (dubai )?marina /, "Dubai Marina"], [/ the palm | palm /, "Palm Jumeirah"],
  [/ mbr( city)? /, "Mohammed Bin Rashid City (MBR City)"], [/ dubai hills /, "Dubai Hills Estate"], [/ creek harbour /, "Dubai Creek Harbour"],
  [/ sports city /, "Dubai Sports City"], [/ silicon oasis /, "Dubai Silicon Oasis"],
];

export function areaIn(q: string, names: readonly string[]): { names: string[]; rest: string } {
  let text = normalise(q);
  // A building name may hold an area word ("Marina Gate", "23 Marina"): those are left for the building search.
  const found = communitiesIn(q, names);
  for (const [re, name] of ALIASES) if (re.test(text) && names.includes(name) && !found.includes(name)) found.push(name);
  const words = (n: string) => normalise(n.replace(/\([^)]*\)/g, " ")).trim();
  for (const n of found) {
    text = text.replace(` ${words(n)} `, " ");
    for (const [re, name] of ALIASES) if (name === n) text = text.replace(re, " ");
  }
  return { names: found, rest: text.trim() };
}

export function parseBeds(t: string): number | undefined {
  if (/\bstudios?\b/.test(t)) return 0;
  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
  const m = /\b([1-4]|one|two|three|four)\s*-?\s*(?:bed(?:room)?s?|br|bhk|b\/r)\b/.exec(t);
  return m ? words[m[1]] ?? Number(m[1]) : undefined;
}

/** "under 2 million", "below 1.5m", "budget 900k", "up to AED 120,000". */
export function parseCeiling(t: string): number | undefined {
  const m = /(?:under|below|less than|up to|max(?:imum)?(?: of)?|budget(?: of| is)?|within|<)\s*(?:aed|dhs?)?\s*(\d[\d,]*(?:\.\d+)?)\s*(million|mn|m\b|thousand|k\b)?/i.exec(t)
    ?? /(?:aed|dhs?)\s*(\d[\d,]*(?:\.\d+)?)\s*(million|mn|m\b|thousand|k\b)?\s*(?:budget|or less|max)/i.exec(t);
  if (!m) return undefined;
  let n = Number(m[1].replace(/,/g, ""));
  const unit = (m[2] ?? "").toLowerCase();
  if (unit.startsWith("m")) n *= 1e6;
  else if (unit === "k" || unit === "thousand") n *= 1e3;
  return n >= 5_000 ? Math.round(n) : undefined; // "within 2 km" is not a price
}

export function parseYield(t: string): number | undefined {
  const m = /(?:yield|return|roi)s?\s*(?:of\s*)?(?:over|above|at least|more than|>)\s*(\d+(?:\.\d+)?)\s*%?/i.exec(t)
    ?? /(?:over|above|at least|more than)?\s*(\d+(?:\.\d+)?)\s*(?:%|percent)\s*\+?\s*(?:or more\s*)?(?:gross\s*)?(?:yield|return|roi)/i.exec(t);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 30 ? n : undefined;
}

export function parseNear(t: string): FacilityId | undefined {
  const m = /\b(?:near|close to|next to|walk(?:ing distance)? to|by)\b(.*)$/i.exec(t);
  return m ? facilityIntent(m[1])[0] : undefined;
}

/** "where are yields highest", "colour by price". */
export function parseMetric(t: string): "psf" | "yield" | "sales" | "change" | undefined {
  if (!/\b(where|which areas?|colou?r|highest|busiest|show (me )?(the )?(yields?|prices?|sales))\b/i.test(t)) return undefined;
  if (/yields?|return/i.test(t)) return "yield";
  if (/busiest|most sales|sales activity|selling/i.test(t)) return "sales";
  if (/risen|rising|fallen|change|gone up|went up/i.test(t)) return "change";
  if (/prices?|expensive|cheap/i.test(t)) return "psf";
  return undefined;
}

export const isBack = (t: string) => /^\s*(go )?(back|undo)( please)?\s*[.!]?\s*$/i.test(t);
export const isClear = (t: string) => /^\s*(clear|reset|show (me )?(all|everything)( buildings)?)\s*[.!]?\s*$/i.test(t);

/** The conditions in a question. Area comes in separately because it needs the list of communities. */
export function conditionsIn(q: string, areaSlug?: string): Conditions {
  const beds = parseBeds(q), ceiling = parseCeiling(q), y = parseYield(q), near = parseNear(q);
  const rent = /\brent|per year|a year|yearly|annual|lease/i.test(q) && !/\b(buy|sale|sold|purchase)/i.test(q);
  const isRent = ceiling !== undefined && (rent || ceiling < 400_000);
  return {
    ...(areaSlug ? { master: areaSlug } : {}),
    ...(beds !== undefined ? { beds } : {}),
    ...(ceiling !== undefined ? (isRent ? { rentUnder: ceiling } : { under: ceiling }) : {}),
    ...(y !== undefined ? { yield: y } : {}),
    ...(near ? { near } : {}),
  };
}

const FILLER = new Set(("show me take go to open find where is the a an tell about what whats how much of in at for on please can you i want see building " +
  "price prices rent rents yield gross return service charge charges per sq ft sqft and it its this here there does do are sell sold cost costs " +
  "median average annual year sales map view details info information compare with vs versus between").split(" "));

/** What is left once the question words are gone: the part that may be a building's name. */
export function nameIn(q: string): string {
  return normalise(q).trim().split(" ").filter((w) => w && !FILLER.has(w)).join(" ");
}

/** "compare 23 marina and princess tower" -> the two names. */
export function compareNames(q: string): [string, string] | null {
  const m = /^\s*(?:compare\s+)?(.+?)\s+(?:and|vs\.?|versus|with|to)\s+(.+?)\s*[?.]?\s*$/i.exec(q);
  return m && /compare|\bvs\.?\b|versus/i.test(q) ? [nameIn(m[1]), nameIn(m[2])] : null;
}

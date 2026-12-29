/** Several conditions on the map at once, kept in the URL as ?f=q:master=dubai-marina;beds=2;under=2000000.
 *  Pure parsing and wording; the database query is in lib/askQueries.ts. */
import { FACILITIES, type FacilityId } from "./facilities";

export type Conditions = {
  master?: string;        // master community link name, e.g. dubai-marina
  beds?: number;          // 0 = studio, 1..4
  under?: number;         // median sale price at or under, AED
  rentUnder?: number;     // median annual rent at or under, AED
  yield?: number;         // gross yield at or over, percent
  near?: FacilityId;
};

const num = (v: string, min: number, max: number) => (/^\d+(\.\d+)?$/.test(v) && Number(v) >= min && Number(v) <= max ? Number(v) : undefined);

export function parseConditions(value: string): Conditions | null {
  const c: Conditions = {};
  for (const part of value.split(";")) {
    const [k, v = ""] = part.split("=");
    if (k === "master" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) c.master = v;
    else if (k === "beds") c.beds = num(v, 0, 4);
    else if (k === "under") c.under = num(v, 10_000, 1_000_000_000);
    else if (k === "rentunder") c.rentUnder = num(v, 5_000, 100_000_000);
    else if (k === "yield") c.yield = num(v, 1, 30);
    else if (k === "near" && FACILITIES.some((f) => f.id === v)) c.near = v as FacilityId;
  }
  return Object.values(c).some((v) => v !== undefined) ? c : null;
}

export function encodeConditions(c: Conditions): string {
  return ([["master", c.master], ["beds", c.beds], ["under", c.under], ["rentunder", c.rentUnder], ["yield", c.yield], ["near", c.near]] as const)
    .filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join(";");
}

export const bedsLabel = (beds: number) => (beds === 0 ? "studio" : `${beds}-bed`);
const money = (n: number) => (n >= 1e6 ? `AED ${Number((n / 1e6).toFixed(2))}M` : `AED ${Math.round(n / 1000)}K`);
const NEAR_WORD: Record<FacilityId, string> = { metro: "a metro", hospital: "a hospital", school: "a school", mall: "a mall", park: "a park" };

/** Short plain description, e.g. "Dubai Marina · 2-bed sold under AED 2M". `area` is the community's proper name. */
export function describeConditions(c: Conditions, area?: string): string {
  const b = c.beds === undefined ? "" : `${bedsLabel(c.beds)} `;
  return [
    c.master ? area ?? c.master.replace(/-/g, " ") : null,
    c.under !== undefined ? `${b}sold under ${money(c.under)}` : null,
    c.rentUnder !== undefined ? `${b}rent under ${money(c.rentUnder)} a year` : null,
    c.under === undefined && c.rentUnder === undefined && c.beds !== undefined ? `with ${b}sales` : null,
    c.yield !== undefined ? `yield ${c.yield}% or more` : null,
    c.near ? `near ${NEAR_WORD[c.near]}` : null,
  ].filter(Boolean).join(" · ");
}

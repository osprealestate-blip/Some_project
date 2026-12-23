/** Which Nearby places are fit to show. The place data (KHDA, DHA, OpenStreetMap) holds rows that are not a named place
 *  of that kind: a park that is just "Park", a school that is just "School", a jeweller or a telehealth app filed as a
 *  clinic. They are left out here, by rule, so a fresh load cannot bring them back. The pipeline applies the same rules
 *  when it loads (pipeline/src/dpi/load/poi_rules.py); keep the two lists in step. */

/** A name that says only what kind of place it is. Not a name anyone could find on a map. */
export const GENERIC_PLACE_NAMES: readonly string[] = [
  "park", "school", "nursery", "kindergarten", "clinic", "hospital", "medical centre", "medical center", "pharmacy",
  "mall", "shopping mall", "supermarket", "gym", "cafe", "restaurant", "beach", "mosque", "unnamed", "unknown", "n/a",
];

/** Names that are not a school although the source files them as one (a coding or tuition centre, for example). */
const NOT_A_SCHOOL = /\b(icademy|kinderopvang|smallsteps|leidsche)\b/i; // the last three: a Dutch childcare row mapped in Dubai by mistake

/** Health rows that are not a place you can visit: shops and online services. */
const NOT_HEALTH_WORDS = ["jewel\\w*", "gold", "diamonds?", "telehealth", "tele-health", "telemedicine", "tele-medicine", "virtual", "online", "e-clinic", "school", "schools"]; // a school filed as a clinic is the same school, listed under Schools
export const NOT_A_HEALTH_PLACE_PATTERN = `\\m(${NOT_HEALTH_WORDS.join("|")})\\M`; // Postgres word boundaries
const NOT_A_HEALTH_PLACE = new RegExp(`\\b(${NOT_HEALTH_WORDS.join("|")})\\b`, "i");

export function isGenericPlaceName(name: string): boolean {
  return GENERIC_PLACE_NAMES.includes(name.trim().toLowerCase().replace(/\s+/g, " "));
}

/** False for a row that should not be listed or counted in the Life Score. */
export function isUsablePlace(p: { category: string; name: string }): boolean {
  const name = (p.name ?? "").trim();
  if (!name || isGenericPlaceName(name)) return false;
  if (p.category === "school" && NOT_A_SCHOOL.test(name)) return false;
  if (p.category === "health" && NOT_A_HEALTH_PLACE.test(name)) return false;
  return true;
}

/** Words of the school rule as a Postgres regex (case-insensitive), for SQL. */
export const NOT_A_SCHOOL_PATTERN = "\\m(icademy|kinderopvang|smallsteps|leidsche)\\M";

/** SQL condition for a pois row aliased `alias`, taking the three parameters at the given positions:
 *  generic names (text[]), the health pattern and the school pattern. */
export function usablePoiSql(alias: string, generic: number, health: number, school: number): string {
  const a = alias;
  return `(btrim(${a}.name) <> '' and lower(btrim(${a}.name)) <> all($${generic}::text[])
    and not (${a}.category = 'health' and ${a}.name ~* $${health})
    and not (${a}.category = 'school' and ${a}.name ~* $${school}))`;
}

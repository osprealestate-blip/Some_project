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
const NOT_A_SCHOOL = /\b(icademy|kinderopvang|smallsteps|leidsche|driving|medical cent(?:er|re)|enrichment|tuition)\b/i; // the last three: a Dutch childcare row mapped in Dubai by mistake

/** Health rows that are never a place you can visit: online services, and schools filed as clinics (listed under Schools). */
const NOT_HEALTH_WORDS = ["telehealth", "tele-health", "telemedicine", "tele-medicine", "virtual", "online", "e-clinic", "school", "schools"];
export const NOT_A_HEALTH_PLACE_PATTERN = `\\m(${NOT_HEALTH_WORDS.join("|")})\\M`; // Postgres word boundaries
const NOT_A_HEALTH_PLACE = new RegExp(`\\b(${NOT_HEALTH_WORDS.join("|")})\\b`, "i");

/** Shop words rule a health row out only when the name has no word that says it is a place of care:
 *  "Gold Trust Medical Centre" and "Black Diamond Dental Clinic" are real clinics; "Gold Souk Jewellery" is not. */
const SHOP_WORDS = ["jewel\\w*", "gold", "diamonds?"];
const CARE_WORDS = ["clinics?", "medical", "dental", "dentist", "hospital", "polyclinic", "diagnostic\\w*", "laborator\\w*", "pharmacy", "physio\\w*", "health ?care"];
const SHOP_PATTERN = `\\m(${SHOP_WORDS.join("|")})\\M`;
const CARE_PATTERN = `\\m(${CARE_WORDS.join("|")})\\M`;
const NOT_A_HEALTH_SHOP = new RegExp(`\\b(${SHOP_WORDS.join("|")})\\b`, "i");
const A_PLACE_OF_CARE = new RegExp(`\\b(${CARE_WORDS.join("|")})\\b`, "i");

/** A place that is plainly not in the UAE although its position is (wrong source data: a Dutch daycare copied onto a
 *  Dubai position in OpenStreetMap). Foreign-language words for a school or daycare. */
const NOT_IN_UAE_WORDS = ["kinderopvang", "kinderdagverblijf", "peuterspeelzaal", "basisschool", "buitenschoolse opvang", "kindertagesst\\w+", "garderie", "ecole maternelle", "escuela infantil"];
const NOT_IN_UAE_PATTERN = `\\m(${NOT_IN_UAE_WORDS.join("|")})\\M`;
const NOT_IN_UAE = new RegExp(`\\b(${NOT_IN_UAE_WORDS.join("|")})\\b`, "i");

export function isGenericPlaceName(name: string): boolean {
  return GENERIC_PLACE_NAMES.includes(name.trim().toLowerCase().replace(/\s+/g, " "));
}

/** False for a row that should not be listed or counted in the Life Score. */
export function isUsablePlace(p: { category: string; name: string; source?: string }): boolean {
  const name = (p.name ?? "").trim();
  if (!name || isGenericPlaceName(name)) return false;
  if (p.category === "school" && NOT_A_SCHOOL.test(name)) return false;
  if (p.category === "school" && p.source !== undefined && p.source !== "khda" && !A_SCHOOL.test(name)) return false;
  if (NOT_IN_UAE.test(name)) return false;
  if (p.category === "health" && (NOT_A_HEALTH_PLACE.test(name) || (NOT_A_HEALTH_SHOP.test(name) && !A_PLACE_OF_CARE.test(name)))) return false;
  return true;
}

/** Words of the school rule as a Postgres regex (case-insensitive), for SQL. */
export const NOT_A_SCHOOL_PATTERN = "\\m(icademy|kinderopvang|smallsteps|leidsche|driving|medical cent(er|re)|enrichment|tuition)\\M";

/** A school row that is not from the KHDA list must say in its name that it is a school. The other sources tag driving
 *  institutes, dormitories and childcare centres as schools. */
const SCHOOL_WORDS = ["school", "schools", "academy", "college", "lycee", "lycée", "gymnasium"];
const SCHOOL_PATTERN = `\\m(${SCHOOL_WORDS.join("|")})\\M|مدرسة`;
const A_SCHOOL = new RegExp(`(?<![\\p{L}])(${SCHOOL_WORDS.join("|")})(?![\\p{L}])|مدرسة`, "iu");

/** SQL condition for a pois row aliased `alias`, taking the three parameters at the given positions:
 *  generic names (text[]), the health pattern and the school pattern. */
export function usablePoiSql(alias: string, generic: number, health: number, school: number): string {
  const a = alias;
  return `(btrim(${a}.name) <> '' and lower(btrim(${a}.name)) <> all($${generic}::text[])
    and not (${a}.category = 'health' and ${a}.name ~* $${health})
    and not (${a}.category = 'health' and ${a}.name ~* '${SHOP_PATTERN}' and not ${a}.name ~* '${CARE_PATTERN}')
    and not ${a}.name ~* '${NOT_IN_UAE_PATTERN}'
    and not (${a}.category = 'school' and ${a}.name ~* $${school})
    and not (${a}.category = 'school' and ${a}.source is distinct from 'khda' and not ${a}.name ~* '${SCHOOL_PATTERN}'))`;
}

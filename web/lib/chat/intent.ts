/** Prepared-answer chat, step 1: decide what a question is about. Pure text rules, no model and no database, so it is free,
 *  instant and testable. Anything it cannot place gets a polite "I can't answer that here" with the questions it can answer. */
import { masterAbbreviation } from "../masterCommunities";

export type Intent =
  | "refuse_personal" | "refuse_advice" | "refuse_sensitive"
  | "golden_visa" | "fees_mortgage" | "rent_increase" | "service_charge" | "handover" | "rent_vs_buy" | "compare"
  | "fair_price" | "yield" | "activity" | "rent" | "price" | "area_guide" | "unknown";

const has = (q: string, re: RegExp) => re.test(q);

export function normalise(q: string): string {
  return ` ${q.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9%$.\s]+/g, " ").replace(/\s+/g, " ").trim()} `;
}

/** Master communities named in the question, in the order they appear. Matches the full name, the bracketed short name (JVC),
 *  and the name without a leading "Dubai" (Marina, Hills) when that is unique. */
export function communitiesIn(q: string, names: readonly string[]): string[] {
  const text = normalise(q);
  const base = (n: string) => n.replace(/\([^)]*\)/g, " ").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ").trim();
  const keys: { key: string; name: string }[] = [];
  const short = names.map((n) => base(n).replace(/^dubai /, "").replace(/ dubai$/, "").replace(/ estate$/, ""));
  names.forEach((n, i) => {
    const b = base(n);
    if (b.length >= 3) keys.push({ key: b, name: n });
    const ab = masterAbbreviation(n);
    if (ab && ab.length >= 2) keys.push({ key: ab.replace(/-/g, " "), name: n });
    const s = short[i];
    if (s !== b && s.length >= 5 && short.filter((x) => x === s).length === 1) keys.push({ key: s, name: n });
  });
  keys.sort((a, b) => b.key.length - a.key.length);
  const found: { name: string; at: number }[] = [];
  let rest = text;
  for (const { key, name } of keys) {
    if (found.some((f) => f.name === name)) continue;
    const at = rest.indexOf(` ${key} `);
    if (at === -1) continue;
    found.push({ name, at: text.indexOf(` ${key} `) });
    rest = rest.replace(` ${key} `, " ".repeat(key.length + 2)); // do not match the same words twice
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.name);
}

export function classify(q: string, communityCount: number): Intent {
  const t = normalise(q);
  if (has(t, /who owns|owners? (name|phone|number|contact|details)|(phone|mobile|whatsapp) number|contact (of )?(the )?(owner|landlord)|tenants? (name|details)|emirates id|passport/)) return "refuse_personal";
  if (has(t, /rent (or|vs\.?|versus) buy|buy (or|vs\.?|versus) rent|renting or buying|buying or renting|rent vs buy/)) return "rent_vs_buy";
  if (has(t, /will (the )?(prices?|rents?|market|property)|going to (rise|fall|go up|go down|drop|crash)|forecast|predict|good investment|should i (buy|invest|sell|rent)|worth (buying|investing)|best (investment|area to invest)|guarantee|safe investment|bubble/)) return "refuse_advice";
  if (has(t, /nationalit|which (race|religion)|mostly (indian|pakistani|arab|russian|british|chinese|western)|crime|is it safe|how safe|is .* safe\b|security situation|\bwar\b|conflict|attack|missile|terror/)) return "refuse_sensitive";
  if (has(t, /golden visa|10 ?year visa|ten year visa|residency|residence visa|investor visa|\bvisa\b/)) return "golden_visa";
  if (has(t, /rent increase|increase (my |the )?rent|raise (my |the |it|the rent)|landlord.*(raise|increase)|renewal|rera (rental )?index|rental index|rent cap|decree 43/)) return "rent_increase";
  if (has(t, /service charges?|maintenance fees?|owners association|\boa fees?\b|sinking fund/)) return "service_charge";
  if (has(t, /mortgage|dld fees?|transfer fees?|registration fees?|\bfees\b|down ?payment|agent (fee|commission)|commission|trustee|closing costs?|cost of buying|buying costs?|stamp duty/)) return "fees_mortgage";
  if (has(t, /handover|handed over|off ?plan|completion date|under construction|payment plan|when will .* (be )?(ready|complete|finish)|launch date/)) return "handover";
  if (has(t, /compare|\bvs\.?\b|versus|difference between|better than/)) return "compare";
  if (has(t, /fair price|overpriced|over priced|undervalued|valuation|asking price|is .* price (fair|ok|right)|how much is my|value of my|worth my/)) return "fair_price";
  if (has(t, /yield|\broi\b|return on|rental return|gross return/)) return "yield";
  if (has(t, /how many (sales|transactions|deals)|transactions|sales volume|how busy|demand|liquid|activity|number of sales/)) return "activity";
  if (has(t, /\brents?\b|rental|rented|renting|lease|per year to rent|annual rent/)) return "rent";
  if (has(t, /price|per sq ?ft|psf|sqft|square f|how much|cost per|average|median|cheap|expensive|afford/)) return "price";
  if (has(t, /near|nearby|schools?|metro|supermarket|hospital|parks?|walk|commute|like to live|area guide|tell me about|what is .* like|overview|\babout\b|life score|neighbou?rhood|restaurants?|beach/)) return "area_guide";
  if (communityCount === 1) return "area_guide";
  return "unknown";
}

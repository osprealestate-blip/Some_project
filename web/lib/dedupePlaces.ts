/** Drops repeated rows in a Nearby list. Order is preserved; the row kept is the nearest.
 *  - Same name at the same distance (to the nearest 10 m): one place listed twice in the source data.
 *  - Same name and kind of a school, hospital, mall or park, at any distance: the same place held twice (KHDA's rounded
 *    position and OpenStreetMap's exact one, or a building outline and its entrance), so it is shown once, nearest.
 *  Chains with many branches (a supermarket, a cafe, a bus stop) keep each branch that is at a different distance. */
type P = { name: string; distance_m: number; category?: string; subcategory?: string | null };

const ONE_PER_NAME = new Set(["school", "hospital", "mall", "park", "beach", "metro", "tram"]);

/** "The Dubai Mall", "Dubai  Mall." and "dubai mall" are one name. */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, " ").replace(/^the /, "").trim();
}

export function dedupePlaces<T extends P>(places: T[]): T[] {
  const nearest = new Map<string, T>();
  const keyOf = (p: T) => {
    const k = nameKey(p.name);
    const kind = p.category === "school" ? "school" : p.subcategory ?? "";
    return ONE_PER_NAME.has(kind) ? `one|${kind}|${k}` : `at|${k}|${Math.round(p.distance_m / 10)}`;
  };
  for (const p of places) {
    const k = keyOf(p);
    const cur = nearest.get(k);
    if (!cur || p.distance_m < cur.distance_m) nearest.set(k, p);
  }
  const keep = new Set(nearest.values());
  return places.filter((p) => keep.has(p));
}

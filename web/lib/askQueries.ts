/** Buildings that meet every condition asked for. Reads the figures the pipeline already produced; nothing is computed
 *  beyond the same medians the building pages show. A figure needs 3 sales behind it (the pipeline's own floor). */
import type { Conditions } from "./askFilter";
import { query } from "./db";
import { NEAR_RADIUS_M } from "./mapFilter";
import { resolveMaster } from "./masterQueries";
import { GENERIC_PLACE_NAMES, NOT_A_HEALTH_PLACE_PATTERN, NOT_A_SCHOOL_PATTERN, usablePoiSql } from "./placeNames";
import { MIN_CONFIDENCE } from "./queries";

const KIND: Record<string, [string, string | null]> = { metro: ["transit", "metro"], hospital: ["health", "hospital"], school: ["school", null], mall: ["lifestyle", "mall"], park: ["lifestyle", "park"] };

export type Matches = { area: string | null; slugs: string[]; unplaced: number; periodEnd: string | null };

export async function matchingBuildings(c: Conditions): Promise<Matches> {
  const area = c.master ? await resolveMaster(c.master) : null;
  if (c.master && !area) return { area: null, slugs: [], unplaced: 0, periodEnd: null };
  const params: unknown[] = [MIN_CONFIDENCE, c.beds ?? -1];
  const p = (v: unknown) => `$${params.push(v)}`;
  const where = ["b.match_confidence >= $1"];
  if (area) where.push(`b.master_community = ${p(area)}`);
  if (c.under !== undefined) where.push(`s.sale_count_12m >= 3 and s.sale_median_price_12m <= ${p(c.under)}`);
  if (c.rentUnder !== undefined) where.push(`s.rent_median_12m <= ${p(c.rentUnder)}`);
  if (c.under === undefined && c.rentUnder === undefined && c.beds !== undefined) where.push("s.sale_count_12m > 0");
  if (c.yield !== undefined) {
    where.push(`s.rent_median_12m is not null and s.sale_count_12m >= 3 and (case when $2::int = -1
      then (select percentile_cont(0.5) within group (order by y.gross_yield) from building_summary y where y.building_id = b.id and y.rooms >= 0)
      else s.gross_yield end) >= ${p(c.yield / 100)}`);
  }
  if (c.near) {
    const [cat, sub] = KIND[c.near];
    const g = p(GENERIC_PLACE_NAMES), h = p(NOT_A_HEALTH_PLACE_PATTERN), sc = p(NOT_A_SCHOOL_PATTERN);
    where.push(`(b.geom is not null and exists (select 1 from pois o where o.active and o.category = ${p(cat)} and (${p(sub)}::text is null or o.subcategory = $${params.length})
      and ${usablePoiSql("o", Number(g.slice(1)), Number(h.slice(1)), Number(sc.slice(1)))}
      and ST_DWithin(o.geom::geography, ST_PointOnSurface(b.geom)::geography, ${p(NEAR_RADIUS_M[c.near])})))`);
    if (c.near === "hospital") where[where.length - 1] = where[where.length - 1].replace("and ST_DWithin", "and o.name !~* 'pharmacy' and ST_DWithin");
  }
  const rows = await query<{ slug: string; placed: boolean; period_end: string | null }>(
    `select b.slug, (b.geom is not null) as placed, s.period_end::text
       from buildings b join building_summary s on s.building_id = b.id and s.rooms = $2::int
      where ${where.join(" and ")}
      order by s.sale_count_12m desc nulls last`,
    params,
  );
  return {
    area,
    slugs: rows.filter((r) => r.placed).map((r) => r.slug),
    // "Near" cannot be judged for a building with no position, so none are counted as matches then.
    unplaced: c.near ? 0 : rows.filter((r) => !r.placed).length,
    periodEnd: rows[0]?.period_end ?? null,
  };
}

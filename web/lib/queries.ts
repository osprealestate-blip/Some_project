/** Every SQL query the web app runs. Only market fields are selected; public tables hold no personal data.
 *  Dates come back as ISO text, counts as integers. Figures follow the rules in pipeline/src/dpi/metrics. */
import { unstable_cache } from "next/cache";
import type { BuildingServiceCharge, CommunityServiceCharge } from "./serviceCharge";
import type { SchoolRatingRow } from "@/lib/schoolSummary";
import { one, query } from "./db";
import { tidyName } from "./tidyName";
import type { Comparables } from "./fairPrice";
import type { FacilityId, NearestFacility } from "./facilities";
import type { NearbyPlace } from "./lifeScore";
import { GENERIC_PLACE_NAMES, NOT_A_HEALTH_PLACE_PATTERN, NOT_A_SCHOOL_PATTERN, usablePoiSql } from "./placeNames";

export const SALE_TYPES = ["apartment"];
export const MIN_CONFIDENCE = 0.5; // buildings matched less surely than this stay hidden

export type Summary = {
  rooms: number;
  sale_count_12m: number;
  sale_median_psf_12m: number | null;
  sale_median_price_12m: number | null;
  sale_median_size_12m?: number | null;
  sale_median_psf_prev_12m: number | null;
  rent_count_12m: number;
  rent_median_12m: number | null;
  rent_level?: RentLevel;
  gross_yield: number | null;
  period_end: string;
  source_date: string;
};

/** Extra figures on a community's all-bedrooms row (rooms = -1). */
export type CommunitySummary = Summary & {
  sale_count_ready_12m?: number;
  sale_median_psf_ready_12m?: number | null;
  sale_median_psf_ready_prev_12m?: number | null;
  sale_count_offplan_12m?: number;
  sale_median_psf_offplan_12m?: number | null;
  sale_median_psf_offplan_prev_12m?: number | null;
  like_for_like_change?: number | null;
  like_for_like_towers?: number;
};

export type Community = {
  id: number;
  dm_code: string;
  name_official: string;
  name_common: string | null;
  is_launch: boolean;
};

export type BuildingListItem = {
  slug: string;
  name_en: string;
  community: string;
  dm_code: string | null;
  sale_count_12m: number | null;
  sale_median_psf_12m: number | null;
  rent_median_12m: number | null;
  rent_level: RentLevel;
  gross_yield: number | null;
  /** No map position. */
  unplaced?: boolean;
  /** Unplaced and over half of its 12-month sales are off-plan (estimate). */
  likely_offplan?: boolean;
};

export type Building = {
  master_community?: string | null;
  id: number;
  slug: string;
  name_en: string;
  aliases: string[];
  floors: number | null;
  unit_count: number | null;
  completion_year: number | null;
  height_m: number | null;
  land_number: string | null;
  match_method: string | null;
  match_confidence: number;
  geom_source: string | null;
  building_type: string | null;
  building_kind: string | null;
  building_kind_source: string | null;
  building_kind_confidence: string | null;
  building_kind_basis: Record<string, unknown> | null;
  lng: number | null;
  lat: number | null;
  project: string | null;
  project_id: number | null;
  /** 0 or null in SQL terms never matches: null for a tower in an area with no official community polygon. */
  community_id: number;
  community: string;
  community_official: string;
  dm_code: string | null;
  project_buildings: number;
};

export type SeriesPoint = { period: string; value: number | null; count: number };
export type RecentSale = { txn_date: string; rooms: number | null; size_sqft: number; price: number; price_psf: number; off_plan: boolean | null };

const SUMMARY_COLS = `rooms, sale_count_12m, sale_median_psf_12m, sale_median_price_12m, sale_median_psf_prev_12m,
  rent_count_12m, rent_median_12m, gross_yield, period_end::text, source_date::text`;
const COMMUNITY_COLS = `${SUMMARY_COLS}, sale_count_ready_12m, sale_median_psf_ready_12m, sale_median_psf_ready_prev_12m,
  sale_count_offplan_12m, sale_median_psf_offplan_12m, sale_median_psf_offplan_prev_12m, like_for_like_change,
  like_for_like_towers`;

export async function dataFreshness(): Promise<{ period_end: string | null; source_date: string | null }> {
  return (
    (await one<{ period_end: string | null; source_date: string | null }>(
      "select max(period_end)::text as period_end, max(source_date)::text as source_date from community_summary",
    )) ?? { period_end: null, source_date: null }
  );
}

/** Newest date in each public file, for the freshness line. Each part is optional so one missing table never hides the rest. */
export async function freshnessStamps(): Promise<{ salesTo: string | null; rentsTo: string | null; projectsAsOf: string | null }> {
  const get = async (sql: string) => (await one<{ d: string | null }>(sql).catch(() => null))?.d ?? null;
  const [salesTo, rentsTo, projectsAsOf] = await Promise.all([
    get("select max(period_end)::text as d from community_summary"),
    get("select max(start_date)::text as d from rent_contracts where start_date <= (select max(txn_date) from transactions)"),
    get("select max(source_date)::text as d from dld_projects"),
  ]);
  return { salesTo, rentsTo, projectsAsOf };
}

/** Communities that have at least one building page, for the "more areas" list. Counts only. */
export async function areasWithBuildings(): Promise<{ dm_code: string; name: string; buildings: number; sales: number }[]> {
  return query(
    `select c.dm_code, coalesce(c.name_common, c.name_official) as name, count(b.id)::int as buildings,
            coalesce((select sale_count_12m from community_summary s where s.community_id = c.id and s.rooms = -1), 0)::int as sales
       from communities c join buildings b on b.community_id = c.id and b.match_confidence >= $1
      where c.dm_code is not null group by c.id order by sales desc, name limit 150`,
    [MIN_CONFIDENCE],
  );
}

// ---------- communities ----------

/** Areas that have sales figures, for the area-comparison picker. */
export async function areasWithFigures(): Promise<{ dm_code: string; name: string; sales: number }[]> {
  return query(
    `select c.dm_code, coalesce(c.name_common, c.name_official) as name, s.sale_count_12m::int as sales
       from communities c join community_summary s on s.community_id = c.id and s.rooms = -1
      where c.dm_code is not null and s.sale_count_12m > 0 order by name limit 300`,
  );
}

/** Community summary rows for the given area codes (all-bedroom row plus per-bedroom yields). */
export async function summariesForCodes(codes: string[]): Promise<{ code: string; name: string; rows: CommunitySummary[] }[]> {
  if (!codes.length) return [];
  const cs = await query<{ id: number; dm_code: string; name: string }>(
    "select id, dm_code, coalesce(name_common, name_official) as name from communities where dm_code = any($1)", [codes]);
  const out = await Promise.all(cs.map(async (c) => ({ code: c.dm_code, name: c.name, rows: await communitySummaries(c.id) })));
  return codes.map((k) => out.find((o) => o.code === k)).filter((o): o is NonNullable<typeof o> => !!o);
}

export async function launchCommunities(): Promise<(Community & { summary: CommunitySummary | null; buildings: number })[]> {
  const rows = await query<Community & { summary: CommunitySummary | null; buildings: number }>(
    `select c.id, c.dm_code, c.name_official, c.name_common, c.is_launch,
            (select row_to_json(s) from (select ${COMMUNITY_COLS} from community_summary
               where community_id = c.id and rooms = -1) s) as summary,
            (select count(*)::int from buildings b where b.community_id = c.id and b.match_confidence >= $1) as buildings
       from communities c where c.is_launch order by c.name_common nulls last, c.name_official`,
    [MIN_CONFIDENCE],
  );
  return rows;
}

export async function communityByCode(code: string): Promise<Community | null> {
  return one<Community>(
    "select id, dm_code, name_official, name_common, is_launch from communities where dm_code = $1",
    [code],
  );
}

export async function communitySummaries(id: number): Promise<CommunitySummary[]> {
  return query<CommunitySummary>(`select ${COMMUNITY_COLS} from community_summary where community_id = $1 order by rooms`, [id]);
}

/** Quarterly medians over ten years from the monthly table (median of monthly medians, weighted by nothing). */
export async function communitySeries(id: number): Promise<{ sales: SeriesPoint[]; rents: SeriesPoint[] }> {
  const rows = await query<{ period: string; psf: number | null; sale_count: number; rent: number | null; rent_count: number }>(
    `select date_trunc('quarter', period)::date::text as period,
            percentile_cont(0.5) within group (order by sale_median_psf) as psf, sum(sale_count)::int as sale_count,
            percentile_cont(0.5) within group (order by rent_median) as rent, sum(rent_count)::int as rent_count
       from community_metrics where community_id = $1 and rooms = -1 group by 1 order by 1`,
    [id],
  );
  return {
    sales: rows.map((r) => ({ period: r.period, value: r.sale_count >= 5 ? r.psf : null, count: r.sale_count })),
    rents: rows.map((r) => ({ period: r.period, value: r.rent_count >= 5 ? r.rent : null, count: r.rent_count })),
  };
}

export async function communityBuildings(id: number, limit = 1000): Promise<BuildingListItem[]> {
  return query<BuildingListItem>(
    `select b.slug, b.name_en, coalesce(c.name_common, c.name_official) as community, c.dm_code,
            s.sale_count_12m, s.sale_median_psf_12m, s.rent_median_12m, s.rent_level,
            -- A yield only next to the rent it comes from: none when the building shows no rent.
            case when s.rent_median_12m is not null then
              (select percentile_cont(0.5) within group (order by gross_yield) from building_summary y
                where y.building_id = b.id and y.rooms >= 0) end as gross_yield,
            (b.geom is null) as unplaced,
            (b.geom is null and s.sale_count_12m > 0 and s.sale_count_offplan_12m * 2 > s.sale_count_12m) as likely_offplan
       from buildings b join communities c on c.id = b.community_id
       left join building_summary s on s.building_id = b.id and s.rooms = -1
      where b.community_id = $1 and b.match_confidence >= $2
      order by s.sale_count_12m desc nulls last, s.sale_count_all desc nulls last, b.name_en limit $3`,
    [id, MIN_CONFIDENCE, limit],
  );
}

// ---------- buildings ----------

export async function buildingBySlug(slug: string): Promise<Building | null> {
  return one<Building>(
    `select b.id, b.slug, b.name_en, b.aliases, b.floors, b.unit_count, b.completion_year, b.height_m, b.land_number,
            b.match_method, b.match_confidence, b.geom_source, b.building_type,
            b.building_kind, b.building_kind_source, b.building_kind_confidence, b.building_kind_basis,
            ST_X(ST_PointOnSurface(b.geom)) as lng, ST_Y(ST_PointOnSurface(b.geom)) as lat,
            p.name as project, b.project_id, b.community_id, b.master_community,
            coalesce(c.name_common, c.name_official, b.master_community, 'Dubai') as community,
            coalesce(c.name_official, b.master_community, 'Dubai') as community_official, c.dm_code,
            (select count(*)::int from buildings o where o.project_id = b.project_id) as project_buildings
       from buildings b left join communities c on c.id = b.community_id left join projects p on p.id = b.project_id
      where b.slug = $1 and b.match_confidence >= $2`,
    [slug, MIN_CONFIDENCE],
  );
}

export async function buildingSummaries(id: number): Promise<Summary[]> {
  return query<Summary>(
    `select ${SUMMARY_COLS}, sale_median_size_12m, rent_level from building_summary where building_id = $1 order by rooms`,
    [id],
  );
}

/** Middle half of sale prices (25th to 75th percentile) per bedroom type, same 12-month window and filters as building_summary. */
export async function salePriceRanges(buildingId: number, periodEnd: string | null): Promise<{ rooms: number; count: number; p25: number; p75: number }[]> {
  if (!periodEnd) return [];
  return query<{ rooms: number; count: number; p25: number; p75: number }>(
    `select least(rooms, 4)::int as rooms, count(*)::int as count,
            percentile_cont(0.25) within group (order by price)::float8 as p25,
            percentile_cont(0.75) within group (order by price)::float8 as p75
       from transactions
      where building_id = $1 and excluded is null and property_type = any($2) and rooms is not null
        and txn_date > $3::date - interval '12 months' and txn_date <= $3::date
      group by 1 order by 1`,
    [buildingId, SALE_TYPES, periodEnd.slice(0, 10)],
  );
}

/** Quarterly median price per sq ft (sales) and annual rent (building rents, or the project's when the
 *  building has none), last eight years. Quarters with fewer than 3 deals are left empty. */
export type RentLevel = "building" | "estimated" | "project" | null;

export async function buildingSeries(b: Building): Promise<{ sales: SeriesPoint[]; rents: SeriesPoint[]; rentLevel: RentLevel }> {
  const sales = await query<{ period: string; value: number; count: number }>(
    `select date_trunc('quarter', txn_date)::date::text as period,
            percentile_cont(0.5) within group (order by price_psf) as value, count(*)::int as count
       from transactions
      where building_id = $1 and excluded is null and property_type = any($2)
        and txn_date > (select max(txn_date) from transactions) - interval '8 years'
      group by 1 order by 1`,
    [b.id, SALE_TYPES],
  );
  const rentSql = (col: string) => `
    select date_trunc('quarter', start_date)::date::text as period,
           percentile_cont(0.5) within group (order by annual_rent) as value, count(*)::int as count,
           bool_or(building_match = 'size') as est
      from rent_contracts
     where ${col} = $1 and excluded is null and rooms is not null
       and start_date > (select max(txn_date) from transactions) - interval '8 years'
       and start_date <= (select max(txn_date) from transactions)
     group by 1 order by 1`;
  let rents = await query<{ period: string; value: number; count: number; est?: boolean }>(rentSql("building_id"), [b.id]);
  let rentLevel: RentLevel = rents.length ? (rents.some((r) => r.est) ? "estimated" : "building") : null;
  if (!rents.length && b.project_id) {
    rents = await query(rentSql("project_id"), [b.project_id]);
    rentLevel = rents.length ? "project" : null;
  }
  const thin = (p: { period: string; value: number; count: number }) =>
    ({ period: p.period, count: p.count, value: p.count >= 3 ? p.value : null });
  return { sales: sales.map(thin), rents: rents.map(thin), rentLevel };
}

/** Sales, median price per sq ft, off-plan count and median size for the last 12 months and the 12 before. Counts and medians only. */
export async function activityPeriods(buildingId: number): Promise<{ now: PeriodRow; prev: PeriodRow }> {
  const rows = await query<PeriodRow & { p: string }>(
    `with n as (select max(txn_date) as d from transactions)
     select case when t.txn_date > n.d - interval '12 months' then 'now' else 'prev' end as p,
            count(*)::int as sales, percentile_cont(0.5) within group (order by t.price_psf) as "medianPsf",
            count(*) filter (where t.off_plan)::int as "offPlan", percentile_cont(0.5) within group (order by t.size_sqft) as "medianSize"
       from transactions t, n
      where t.building_id = $1 and t.excluded is null and t.property_type = any($2) and t.txn_date > n.d - interval '24 months'
      group by 1`,
    [buildingId, SALE_TYPES],
  );
  const empty: PeriodRow = { sales: 0, medianPsf: null, offPlan: 0, medianSize: null };
  const get = (k: string) => rows.find((r) => r.p === k) ?? empty;
  return { now: get("now"), prev: get("prev") };
}
type PeriodRow = { sales: number; medianPsf: number | null; offPlan: number; medianSize: number | null };

/** Latest counted sales: market fields only (no unit numbers, no parties). */
export async function recentSales(id: number, limit = 15): Promise<RecentSale[]> {
  return query<RecentSale>(
    `select txn_date::text, rooms, size_sqft, price::float8 as price, price_psf, off_plan
       from transactions where building_id = $1 and excluded is null
      order by txn_date desc, id desc limit $2`,
    [id, limit],
  );
}

export type Place = NearbyPlace & { source: string; source_date: string; attributes: Record<string, string>; lng: number; lat: number };

/** Places within 2 km, the nearest few per subcategory. */
export async function nearbyPlaces(b: Building, radius = 2000, perKind = 3): Promise<Place[]> {
  if (b.lng == null || b.lat == null) return [];
  return query<Place>(
    `select category, subcategory, name, distance_m, source, source_date, attributes, lng, lat from (
       select p.category, p.subcategory, p.name, p.source, p.source_date::text, p.attributes,
              ST_X(p.geom) as lng, ST_Y(p.geom) as lat,
              ST_Distance(p.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) as distance_m,
              row_number() over (partition by p.category, p.subcategory
                order by p.geom::geography <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) as n
         from pois p
        where p.active and ST_DWithin(p.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
          and ${usablePoiSql("p", 5, 6, 7)}
     ) x where n <= $4 order by distance_m`,
    [b.lng, b.lat, radius, perKind, GENERIC_PLACE_NAMES, NOT_A_HEALTH_PLACE_PATTERN, NOT_A_SCHOOL_PATTERN],
  );
}

/** The nearest metro station, hospital, school, mall and park to a point, however far (straight-line, metres).
 *  School positions from KHDA are rounded to about 1 km: `approx` says so. */
/** Price per sq ft of each counted sale in the 12 months to the newest sale (for a histogram). Market fields only. */
export async function recentPsf(buildingId: number, limit = 600): Promise<number[]> {
  const rows = await query<{ p: number }>(
    `select price_psf::float8 as p from transactions
      where building_id = $1 and excluded is null and property_type = any($2) and price_psf is not null
        and txn_date > (select max(txn_date) from transactions) - interval '12 months'
      order by txn_date desc limit $3`,
    [buildingId, SALE_TYPES, limit],
  );
  return rows.map((r) => r.p);
}

export async function nearestFacilities(lng: number, lat: number): Promise<NearestFacility[]> {
  const rows = await query<{ id: FacilityId; name: string; distance_m: number; lng: number; lat: number; attributes: Record<string, string> | null }>(
    `with pt as (select ST_SetSRID(ST_MakePoint($1, $2), 4326) as g)
     select k.id, p.name, p.distance_m, p.lng, p.lat, p.attributes
       from (values ('metro','transit','metro'), ('hospital','health','hospital'), ('school','school',null),
                    ('mall','lifestyle','mall'), ('park','lifestyle','park')) as k(id, cat, sub)
       cross join lateral (
         select o.name, o.attributes, ST_X(o.geom) as lng, ST_Y(o.geom) as lat,
                ST_Distance(o.geom::geography, pt.g::geography) as distance_m
           from pois o, pt
          where o.active and o.category = k.cat and (k.sub is null or o.subcategory = k.sub)
            and ${usablePoiSql("o", 3, 4, 5)}
            and not (k.id = 'hospital' and o.name ~* 'pharmacy')
          order by o.geom <-> pt.g limit 1) p`,
    [lng, lat, GENERIC_PLACE_NAMES, NOT_A_HEALTH_PLACE_PATTERN, NOT_A_SCHOOL_PATTERN],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, distanceM: Math.round(r.distance_m), lng: r.lng, lat: r.lat, approx: !!r.attributes?.approx_location }));
}

export async function siblingBuildings(b: Building): Promise<{ slug: string; name_en: string }[]> {
  if (!b.project_id) return [];
  return query(
    "select slug, name_en from buildings where project_id = $1 and id <> $2 and match_confidence >= $3 order by name_en",
    [b.project_id, b.id, MIN_CONFIDENCE],
  );
}

// ---------- search & map ----------

export type SearchHit = { kind: "building" | "community" | "developer" | "cluster"; slug: string; name: string; community: string | null; psf: number | null; unplaced?: boolean; likelyOffPlan?: boolean };

export async function search(q: string, limit = 12): Promise<SearchHit[]> {
  const term = q.trim().toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (term.length < 2) return [];
  const communities = await query<SearchHit>(
    `select 'community' as kind, dm_code as slug, coalesce(name_common, name_official) as name,
            case when name_common is not null and name_common <> name_official then name_official end as community,
            null::float8 as psf
       from communities
      where dm_code is not null and (lower(name_official) like '%' || $1 || '%' or lower(coalesce(name_common, '')) like '%' || $1 || '%')
      order by is_launch desc, name_official limit 4`,
    [term],
  );
  const buildings = await query<SearchHit & { score: number }>(
    `select 'building' as kind, b.slug, b.name_en as name, coalesce(c.name_common, c.name_official) as community,
            s.sale_median_psf_12m as psf, (b.geom is null) as unplaced,
            (b.geom is null and s.sale_count_12m > 0 and s.sale_count_offplan_12m * 2 > s.sale_count_12m) as "likelyOffPlan",
            max(greatest(similarity(a.alias_key, $1), case when a.alias_key like $1 || '%' then 0.9
                 when a.alias_key like '%' || $1 || '%' then 0.6 else 0 end)) as score
       from building_aliases a join buildings b on b.id = a.building_id join communities c on c.id = b.community_id
       left join building_summary s on s.building_id = b.id and s.rooms = -1
      where b.match_confidence >= $2 and (a.alias_key % $1 or a.alias_key like '%' || $1 || '%')
      group by b.id, c.name_common, c.name_official, s.sale_median_psf_12m, s.sale_count_12m, s.sale_count_offplan_12m
      order by score desc, s.sale_count_12m desc nulls last limit $3`,
    [term, MIN_CONFIDENCE, limit],
  );
  // Developers, from the DLD Projects data. Skipped quietly where that column is not loaded yet.
  let developers: SearchHit[] = [];
  try {
    developers = await query<SearchHit>(
      `select 'developer' as kind, developer_name as slug, developer_name as name, null::text as community, null::float8 as psf
         from projects where developer_name is not null and lower(developer_name) like '%' || $1 || '%'
        group by developer_name order by count(*) desc limit 3`,
      [term],
    );
  } catch { /* column missing */ }
  // Towers with no official community have no alias row (aliases are per community): found by name.
  const outside = await query<SearchHit>(
    `select 'building' as kind, b.slug, b.name_en as name, b.master_community as community, s.sale_median_psf_12m as psf, (b.geom is null) as unplaced,
            (b.geom is null and s.sale_count_12m > 0 and s.sale_count_offplan_12m * 2 > s.sale_count_12m) as "likelyOffPlan"
       from buildings b left join building_summary s on s.building_id = b.id and s.rooms = -1
      where b.community_id is null and b.match_confidence >= $2 and lower(b.name_en) like '%' || $1 || '%'
      order by s.sale_count_12m desc nulls last, b.name_en limit $3`,
    [term, MIN_CONFIDENCE, limit],
  );
  return [...communities, ...developers, ...buildings.map(({ score: _score, ...h }) => h), ...outside];
}

/** A group of buildings for the map filter: the slugs, and for "near" the straight-line distance to that kind of place. */
export type MapGroup = { slugs: string[]; distances?: Record<string, number> };

const NEAR_KINDS: Record<string, [string, string | null]> = { metro: ["transit", "metro"], hospital: ["health", "hospital"], school: ["school", null], mall: ["lifestyle", "mall"], park: ["lifestyle", "park"] };

/** Buildings whose nearest place of this kind is within `radiusM` metres, straight-line. */
export async function buildingsNear(kind: string, radiusM: number): Promise<MapGroup> {
  const k = NEAR_KINDS[kind];
  if (!k) return { slugs: [] };
  const rows = await query<{ slug: string; d: number }>(
    `select b.slug, n.d from buildings b
       cross join lateral (
         select ST_Distance(o.geom::geography, ST_PointOnSurface(b.geom)::geography) as d
           from pois o where o.active and o.category = $1 and ($2::text is null or o.subcategory = $2)
            and ${usablePoiSql("o", 5, 6, 7)}
            and not (coalesce($2::text, '') = 'hospital' and o.name ~* 'pharmacy')
          order by o.geom <-> ST_PointOnSurface(b.geom) limit 1) n
      where b.geom is not null and b.match_confidence >= $3 and n.d <= $4`,
    [k[0], k[1], MIN_CONFIDENCE, radiusM, GENERIC_PLACE_NAMES, NOT_A_HEALTH_PLACE_PATTERN, NOT_A_SCHOOL_PATTERN],
  );
  return { slugs: rows.map((r) => r.slug), distances: Object.fromEntries(rows.map((r) => [r.slug, Math.round(r.d)])) };
}

export async function buildingsByDeveloper(name: string): Promise<MapGroup> {
  const rows = await query<{ slug: string }>(
    `select distinct b.slug from buildings b join projects p on p.id = b.project_id
      where b.geom is not null and b.match_confidence >= $2 and lower(p.developer_name) = lower($1)`,
    [name, MIN_CONFIDENCE],
  );
  return { slugs: rows.map((r) => r.slug) };
}

/** Buildings the pipeline has classified as this use (residential, commercial or mixed). Unclassified buildings never match. */
export async function buildingsByUse(use: string): Promise<MapGroup> {
  const rows = await query<{ slug: string }>(
    `select b.slug from buildings b where b.geom is not null and b.match_confidence >= $2 and b.building_type = $1`,
    [use, MIN_CONFIDENCE],
  );
  return { slugs: rows.map((r) => r.slug) };
}

/** Buildings with this finer kind (school, petrol station, villas and townhouses ...). Buildings with no kind never match. */
export async function buildingsByKind(kind: string): Promise<MapGroup> {
  const rows = await query<{ slug: string }>(
    `select b.slug from buildings b where b.geom is not null and b.match_confidence >= $2 and b.building_kind = $1`,
    [kind, MIN_CONFIDENCE],
  );
  return { slugs: rows.map((r) => r.slug) };
}

export async function buildingsInCommunity(dm: string): Promise<{ name: string; slugs: string[] } | null> {
  const rows = await query<{ slug: string; name: string }>(
    `select b.slug, coalesce(c.name_common, c.name_official) as name from buildings b join communities c on c.id = b.community_id
      where c.dm_code = $1 and b.geom is not null and b.match_confidence >= $2`,
    [dm, MIN_CONFIDENCE],
  );
  return rows.length ? { name: rows[0].name, slugs: rows.map((r) => r.slug) } : null;
}

export type MapFeature = {
  slug: string; name: string; community: string | null; lng: number; lat: number; footprint: string; height: number; approx: boolean;
  psf: number | null; prev_psf: number | null; price: number | null; rent: number | null; rent_level: string | null;
  yield: number | null; sales: number;
};

/** Placed buildings for the map. `footprint` is GeoJSON: the OpenStreetMap outline grown by 2.5 m (so our coloured
 *  tower wraps the grey basemap one instead of flickering against it), or a small octagon round an approximate
 *  position. Positions themselves are untouched here: they come from `dpi place-buildings`. */
/** The one source for the building counts shown on the homepage, the map legend and the API meta:
 *  `listed` buildings are matched to DLD records, `placed` of them have a position and are drawn on the map
 *  (the same filter as mapBuildings), `approx` of those are only a point (drawn as a square block). */
export async function buildingCounts(): Promise<{ listed: number; placed: number; approx: number }> {
  const r = await one<{ listed: number; placed: number; approx: number }>(
    `select count(*)::int as listed, count(geom)::int as placed, count(*) filter (where geom is not null and ST_Dimension(geom) <> 2)::int as approx
       from buildings where match_confidence >= $1`, [MIN_CONFIDENCE]);
  return r ?? { listed: 0, placed: 0, approx: 0 };
}

export async function mapBuildings(): Promise<MapFeature[]> {
  const rows = await query<MapFeature>(
    `select b.slug, b.name_en as name, coalesce(c.name_common, c.name_official) as community,
            ST_X(ST_PointOnSurface(b.geom)) as lng, ST_Y(ST_PointOnSurface(b.geom)) as lat,
            -- A building with only a point position is drawn as a 32 m square block (not a round column, which read as a
            -- dot): the point is exact enough for 'here', the outline is not known, and the map shows it see-through.
            ST_AsGeoJSON(case when ST_Dimension(b.geom) = 2
                              then ST_Buffer(ST_SimplifyPreserveTopology(b.geom, 0.000005)::geography, 2.5)::geometry
                              else ST_Envelope(ST_Buffer(ST_PointOnSurface(b.geom)::geography, 16)::geometry) end, 6) as footprint,
            -- The taller of the OSM height and the DLD floor count: OSM often outlines only the podium, with the tower
            -- drawn as a separate part. At least 12 m, so a coloured block never hides inside the grey basemap one.
            greatest(coalesce(greatest(b.height_m, b.floors * 3.4), 30), 12)::float8 as height,
            ST_Dimension(b.geom) <> 2 as approx,
            s.sale_median_psf_12m as psf, s.sale_median_psf_prev_12m as prev_psf, s.sale_median_price_12m as price,
            s.rent_median_12m as rent, s.rent_level, coalesce(s.sale_count_12m, 0) as sales,
            case when s.rent_median_12m is not null then
              (select percentile_cont(0.5) within group (order by gross_yield) from building_summary y
                where y.building_id = b.id and y.rooms >= 0) end as yield
       from buildings b left join building_summary s on s.building_id = b.id and s.rooms = -1
       left join communities c on c.id = b.community_id
      where b.geom is not null and b.match_confidence >= $1`,
    [MIN_CONFIDENCE],
  );
  return rows.map((r) => ({ ...r, name: tidyName(r.name) })); // same tidy as every other building name (see db.ts)
}

// ---------- tools ----------

/** Sales of this bedroom type over the 12 months to the newest sale: the building first, its community when
 *  the building has fewer than `min` sales. */
export async function comparables(slug: string | null, communityCode: string | null, rooms: number, min = 5): Promise<Comparables | null> {
  const sql = (where: string) => `
    select count(*)::int as count,
           percentile_cont(0.25) within group (order by price_psf) as "p25Psf",
           percentile_cont(0.5) within group (order by price_psf) as "medianPsf",
           percentile_cont(0.75) within group (order by price_psf) as "p75Psf",
           min(txn_date)::text as "from", max(txn_date)::text as "to"
      from transactions t
     where ${where} and t.excluded is null and t.property_type = any($2) and least(t.rooms, 4) = $3
       and t.txn_date > (select max(txn_date) from transactions) - interval '12 months'`;
  if (slug) {
    const r = await one<Omit<Comparables, "scope">>(sql("t.building_id = (select id from buildings where slug = $1)"), [slug, SALE_TYPES, rooms]);
    if (r && r.count >= min) return { scope: "building", ...r };
  }
  const code = communityCode ?? (slug ? (await one<{ dm_code: string }>(
    "select c.dm_code from buildings b join communities c on c.id = b.community_id where b.slug = $1", [slug]))?.dm_code : null);
  if (!code) return null;
  const r = await one<Omit<Comparables, "scope">>(sql("t.community_id = (select id from communities where dm_code = $1)"), [code, SALE_TYPES, rooms]);
  return r && r.count > 0 ? { scope: "community", ...r } : null;
}

export type MarketRent = { scope: "building" | "project" | "community"; median: number; count: number; from: string; to: string };

/** Median annual rent for the bedroom type over the 12 months to the newest data: building, then project, then community. */
export async function marketRent(slug: string | null, communityCode: string | null, rooms: number): Promise<MarketRent | null> {
  const sql = (where: string) => `
    select percentile_cont(0.5) within group (order by annual_rent) as median, count(*)::int as count,
           min(start_date)::text as "from", max(start_date)::text as "to"
      from rent_contracts r
     where ${where} and r.excluded is null and least(r.rooms, 4) = $2
       and r.start_date > (select max(txn_date) from transactions) - interval '12 months'
       and r.start_date <= (select max(txn_date) from transactions)`;
  const tries: [MarketRent["scope"], string, unknown][] = [];
  if (slug) {
    tries.push(["building", "r.building_id = (select id from buildings where slug = $1)", slug]);
    tries.push(["project", "r.project_id = (select project_id from buildings where slug = $1)", slug]);
    tries.push(["community", "r.community_id = (select community_id from buildings where slug = $1)", slug]);
  } else if (communityCode) {
    tries.push(["community", "r.community_id = (select id from communities where dm_code = $1)", communityCode]);
  }
  for (const [scope, where, p] of tries) {
    const r = await one<Omit<MarketRent, "scope">>(sql(where), [p, rooms]);
    if (r && r.count >= 5 && r.median != null) return { scope, ...r };
  }
  return null;
}


export type OffPlanRent = { rooms: number; median: number; count: number; sizeLow: number; sizeHigh: number; from: string; to: string };

/** True when every counted sale of the building in the last 24 months was off-plan: not finished, so no one rents it yet. */
export async function isOffPlanOnly(buildingId: number): Promise<boolean> {
  const r = await one<{ total: number; off: number }>(
    `select count(*)::int as total, count(*) filter (where off_plan is true)::int as off
       from transactions
      where building_id = $1 and excluded is null and property_type = any($2)
        and txn_date > (select max(txn_date) from transactions) - interval '24 months'`,
    [buildingId, SALE_TYPES],
  );
  return !!r && r.total > 0 && r.off === r.total;
}

/** For a tower not yet finished: for each bedroom type it has sold, the median rent of flats of that type and a
 *  similar size (within 20% of the sizes sold) in the same community over the last 12 months. Needs 5+ contracts. */
export async function offPlanRentEstimate(b: Building): Promise<OffPlanRent[]> {
  return query<OffPlanRent>(
    `with sold as (
       select least(rooms, 4) as rooms, percentile_cont(0.5) within group (order by size_sqft) as size
         from transactions
        where building_id = $1 and excluded is null and property_type = any($2) and rooms is not null
          and txn_date > (select max(txn_date) from transactions) - interval '24 months'
        group by 1)
     select s.rooms, percentile_cont(0.5) within group (order by r.annual_rent)::float8 as median, count(*)::int as count,
            (s.size * 0.8)::float8 as "sizeLow", (s.size * 1.2)::float8 as "sizeHigh",
            min(r.start_date)::text as "from", max(r.start_date)::text as "to"
       from sold s
       join rent_contracts r on r.community_id = $3 and r.excluded is null and least(r.rooms, 4) = s.rooms
        and r.size_sqft between s.size * 0.8 and s.size * 1.2
        and r.start_date > (select max(txn_date) from transactions) - interval '12 months'
        and r.start_date <= (select max(txn_date) from transactions)
      group by s.rooms, s.size
     having count(*) >= 5
      order by s.rooms`,
    [b.id, SALE_TYPES, b.community_id],
  );
}

// ---------- compare ----------

/** Buildings and their per-bedroom summaries for the compare page, in the order of the slugs given.
 *  Slugs that match no visible building are skipped; the caller reports them as not found. */
export async function buildingSummariesBySlug(slugs: string[]): Promise<{ building: Building; summaries: Summary[] }[]> {
  const found = await Promise.all(
    slugs.map(async (slug) => {
      const building = await buildingBySlug(slug);
      return building ? { building, summaries: await buildingSummaries(building.id) } : null;
    }),
  );
  return found.filter((x): x is { building: Building; summaries: Summary[] } => x !== null);
}

// ---------- photos ----------

export type BuildingImage = {
  url: string; source: "own" | "wikimedia" | "mapillary" | "map" | "developer"; author: string | null; licence: string | null;
  licence_url: string | null; source_url: string | null; title: string | null; is_primary: boolean;
};

/** Approved photos only. Returns none when the table is not there yet (migration 0006 not applied). */
export async function buildingImages(buildingId: number): Promise<BuildingImage[]> {
  try {
    return await query<BuildingImage>(
      `select url, source, author, licence, licence_url, source_url, title, is_primary
         from building_images where building_id = $1 and approved order by is_primary desc, sort, id limit 8`,
      [buildingId],
    );
  } catch {
    return [];
  }
}

// ---------- off-plan ----------

export type OffPlanProject = {
  slug: string; name_en: string; community: string; dm_code: string | null;
  sales_12m: number; median_psf: number | null; median_price: number | null;
  first_sale: string; last_sale: string;
  developer: string | null; dld_status: string | null; percent_completed: number | null; completion_date: string | null;
};

/** Buildings with off-plan apartment sales in the 12 months to the newest sale, busiest first. Developer, status and
 *  % complete come from the DLD Projects file when it has been loaded (`dpi import-projects`); otherwise they are null. */
export function offPlanProjects(dmCode: string | null, limit = 60): Promise<OffPlanProject[]> {
  // Shared across function instances and cold starts (the query takes 3-10 s on the free database); an hour is plenty
  // because the public data only changes when a new load is pushed.
  return unstable_cache(() => offPlanProjectsUncached(dmCode, limit), ["off-plan-projects-v1", String(dmCode), String(limit)], { revalidate: 3600 })();
}

async function offPlanProjectsUncached(dmCode: string | null, limit: number): Promise<OffPlanProject[]> {
  const base = (extra: string, join: string) => `
    with newest as (select max(txn_date) as d from transactions)
    select b.slug, b.name_en, coalesce(c.name_common, c.name_official) as community, c.dm_code,
           count(*)::int as sales_12m,
           percentile_cont(0.5) within group (order by t.price_psf)::float8 as median_psf,
           percentile_cont(0.5) within group (order by t.price)::float8 as median_price,
           min(t.txn_date)::text as first_sale, max(t.txn_date)::text as last_sale ${extra}
      from transactions t
      join buildings b on b.id = t.building_id and b.match_confidence >= $1
      join communities c on c.id = b.community_id ${join}
     where t.off_plan is true and t.excluded is null and t.property_type = any($2)
       and t.txn_date > (select d from newest) - interval '12 months'
       and ($3::text is null or c.dm_code = $3)
     group by b.slug, b.name_en, c.name_common, c.name_official, c.dm_code ${extra ? ", p.developer_name, p.dld_status, p.percent_completed, p.completion_date" : ""}
    having count(*) >= 3
     order by count(*) desc limit $4`;
  const args = [MIN_CONFIDENCE, SALE_TYPES, dmCode, limit];
  const withProjects = () => query<OffPlanProject>(
    base(", p.developer_name as developer, p.dld_status, p.percent_completed::float8 as percent_completed, p.completion_date::text as completion_date",
      "left join projects p on p.id = b.project_id"), args);
  // Only a missing table or column (42P01, 42703) means the optional projects join is unavailable. Any other
  // failure (timeout, dropped pooled connection on a cold start) is retried once with the same query, so a slow
  // first request does not double the wait or hide the developer and status columns.
  try {
    return await withProjects();
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "42P01" || code === "42703") {
      const rows = await query<OffPlanProject>(base("", ""), args);
      return rows.map((r) => ({ ...r, developer: null, dld_status: null, percent_completed: null, completion_date: null }));
    }
    console.error("offPlanProjects: first attempt failed, retrying", e);
    return await withProjects();
  }
}

// ---------- projects under construction ----------

export type ConstructionProject = {
  name: string; developer: string | null; dld_status: string | null;
  percent_completed: number | null; completion_date: string | null;
  no_of_units?: number | null; no_of_buildings?: number | null; master_project?: string | null;
};

/** Projects in a community that DLD lists as not finished (under construction, not started, pending), soonest date
 *  first, undated last. Read from the DLD Projects file itself (`dld_projects`), so projects with no sales yet are
 *  included. Falls back to the sales-derived `projects` table when `dld_projects` is empty or not loaded, and to []
 *  when neither has data. The date is DLD's planned end date, or its completion date when that is all there is. */
export async function constructionProjects(dmCode: string, limit = 200): Promise<ConstructionProject[]> {
  try {
    const rows = await query<ConstructionProject>(
      `select d.name, d.developer_name as developer, d.dld_status, d.percent_completed::float8 as percent_completed,
              coalesce(d.end_date, d.completion_date)::text as completion_date,
              d.no_of_units, d.no_of_buildings, d.master_project
         from dld_projects d join communities c on c.id = d.community_id
        where c.dm_code = $1
        order by coalesce(d.end_date, d.completion_date) nulls last, d.name limit $2`,
      [dmCode, limit],
    );
    if (rows.length) return rows;
  } catch {
    /* table not created yet: use the sales-derived list below */
  }
  try {
    return await query<ConstructionProject>(
      `select p.name, p.developer_name as developer, p.dld_status, p.percent_completed::float8 as percent_completed,
              p.completion_date::text as completion_date
         from projects p join communities c on c.id = p.community_id
        where c.dm_code = $1 and p.dld_status = 'ACTIVE'
        order by p.completion_date nulls last, p.name limit $2`,
      [dmCode, limit],
    );
  } catch {
    return [];
  }
}

export type HandoverSummary = { underConstruction: number; dueNext12m: number; overdue: number; undated: number };

/** Counts for the community page. `today` is passed in so the result is testable. */
export function handoverSummary(rows: ConstructionProject[], today: Date): HandoverSummary {
  const limit = new Date(today); limit.setFullYear(limit.getFullYear() + 1);
  let dueNext12m = 0, overdue = 0, undated = 0;
  for (const r of rows) {
    if (!r.completion_date) { undated++; continue; }
    const d = new Date(r.completion_date);
    if (d < today) overdue++;
    else if (d <= limit) dueNext12m++;
  }
  return { underConstruction: rows.length, dueNext12m, overdue, undated };
}

/** KHDA-listed schools within 2 km and 5 km of a point, counted by KHDA rating (straight-line). */
export async function schoolRatingCounts(lng: number, lat: number): Promise<SchoolRatingRow[]> {
  return query<SchoolRatingRow>(
    `select nullif(trim(p.attributes->>'rating'), '') as rating,
            count(*) filter (where ST_DWithin(p.geom::geography, pt.g, 2000))::int as within_2km,
            count(*)::int as within_5km
       from pois p, (select ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography as g) pt
      where p.active and p.category = 'school' and ST_DWithin(p.geom::geography, pt.g, 5000)
      group by 1`,
    [lng, lat],
  );
}

export type MatchCoverage = { sales_total: number; sales_linked: number; rents_total: number; rents_linked: number };

/** How many of a community's counted apartment sales and rent contracts in the last 12 months could be tied to a building page.
 *  The rest still count in the area figures; they just have no tower. Counts only. */
export async function matchCoverage(communityId: number): Promise<MatchCoverage | null> {
  return one<MatchCoverage>(
    `select
       (select count(*)::int from transactions t
         where t.community_id = $1 and t.excluded is null and t.property_type = any($2)
           and t.txn_date > (select max(txn_date) from transactions) - interval '12 months') as sales_total,
       (select count(*)::int from transactions t join buildings b on b.id = t.building_id and b.match_confidence >= $3
         where t.community_id = $1 and t.excluded is null and t.property_type = any($2)
           and t.txn_date > (select max(txn_date) from transactions) - interval '12 months') as sales_linked,
       (select count(*)::int from rent_contracts r
         where r.community_id = $1 and r.excluded is null
           and r.start_date > (select max(start_date) from rent_contracts) - interval '12 months') as rents_total,
       (select count(*)::int from rent_contracts r join buildings b on b.id = r.building_id and b.match_confidence >= $3
         where r.community_id = $1 and r.excluded is null
           and r.start_date > (select max(start_date) from rent_contracts) - interval '12 months') as rents_linked`,
    [communityId, SALE_TYPES, MIN_CONFIDENCE],
  );
}


// ---------- service charges ----------

/** The building's filed service charge (DLD Owners Association Service Charges), only when the figure is complete and current. */
export async function buildingServiceCharge(buildingId: number): Promise<BuildingServiceCharge | null> {
  const rows = await query<BuildingServiceCharge>(
    `select psf_total::float8 as psf, ac_psf::float8 as ac_psf, budget_year, assoc_name, source_date::text as source_date
       from building_service_charges where building_id = $1 and complete`,
    [buildingId],
  );
  return rows[0] ?? null;
}

/** Median filed charge across buildings in one community, for buildings with no figure of their own. */
export async function communityServiceCharge(communityId: number | null): Promise<CommunityServiceCharge | null> {
  if (communityId == null) return null;
  const rows = await query<CommunityServiceCharge>(
    `select percentile_cont(0.5) within group (order by s.psf_total)::float8 as median, count(*)::int as n
       from building_service_charges s join buildings b on b.id = s.building_id
      where b.community_id = $1 and s.complete`,
    [communityId],
  );
  return rows[0] && rows[0].n > 0 ? rows[0] : null;
}

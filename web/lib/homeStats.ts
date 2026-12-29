import { unstable_cache } from "next/cache";
import { hasDatabase, query } from "@/lib/db";
import { buildingCounts } from "@/lib/queries";

/** `sourceDate` is the date of the newest record (period_end), the same date community pages show as "Data up to".
 *  Real counts from our own tables for the homepage. Cached for 10 minutes per server instance (the counts are large). */
export type HomeStats = { buildings: number; placed: number; approx: number; sales: number; rents: number; sourceDate: string | null };

// The counts scan ~1.4M rows (about 2 s warm, over 15 s right after a deploy while the database cache is cold). Two rules keep
// the homepage honest: a FAILED load is never remembered (the next visitor retries after 20 s), and the last GOOD numbers are kept
// and shown while a fresh count runs in the background, so one slow moment cannot blank the figures for an hour.
let good: { at: number; value: HomeStats } | null = null;
let inflight: Promise<HomeStats | null> | null = null;
let lastFail = 0;
const TTL_MS = 60 * 60 * 1000;
const RETRY_MS = 20 * 1000;

function refresh(): Promise<HomeStats | null> {
  if (inflight) return inflight;
  inflight = sharedStats()
    .then((v) => { good = { at: Date.now(), value: v }; return v; })
    .catch((e) => { lastFail = Date.now(); console.error("[homeStats] failed", e); return good?.value ?? null; })
    .finally(() => { inflight = null; });
  return inflight;
}

export function homeStats(): Promise<HomeStats | null> {
  if (!hasDatabase()) return Promise.resolve(null);
  if (good && Date.now() - good.at < TTL_MS) return Promise.resolve(good.value);
  if (good) { void refresh(); return Promise.resolve(good.value); } // stale but real: show it, refresh behind
  if (!inflight && Date.now() - lastFail < RETRY_MS) return Promise.resolve(null);
  return refresh();
}

/** The date of the newest DLD record, one small query, so the homepage can always say how fresh the data is. */
export async function dataAsOf(): Promise<string | null> {
  if (!hasDatabase()) return null;
  try {
    const r = await query<{ d: string | null }>("select max(period_end)::text as d from community_summary");
    return r[0]?.d ?? null;
  } catch { return null; }
}

// One count story (same filters as /api/buildings, which draws the map and its legend): `buildings` are matched to DLD records,
// `placed` of them have a position and are drawn, `approx` of those are only a point (drawn as a square block).
// The shared cache lives 1 h, like the map data, so the two never drift apart for long.
// Next's shared data cache survives cold starts and is shared by every function instance, unlike the memory cache above.
const sharedStats = unstable_cache(async () => {
  const v = await loadHomeStats();
  if (!v) throw new Error("home stats unavailable"); // a failed load is not cached
  return v;
}, ["home-stats-v5"], { revalidate: 3600 });

async function loadHomeStats(): Promise<HomeStats | null> {
  let value: HomeStats | null = null;
  try {
    const rows = await query<{ sales: string; rents: string; source_date: string | null }>(
      `select (select count(*) from transactions where excluded is null)::text as sales,
              (select count(*) from rent_contracts where excluded is null)::text as rents,
              (select max(period_end)::text from community_summary) as source_date`,
    );
    const c = await buildingCounts();
    const r = rows[0];
    if (r) value = { buildings: c.listed, placed: c.placed, approx: c.approx, sales: Number(r.sales), rents: Number(r.rents), sourceDate: r.source_date };
  } catch (e) {
    console.error("[homeStats] query failed", e);
    value = null;
  }
  return value;
}

/** "1.4M", "12,300": rounded down so the page never claims more than the data holds. */
export function compactCount(n: number): string {
  if (n >= 1_000_000) return `${Math.floor(n / 100_000) / 10}M`;
  if (n >= 10_000) return `${Math.floor(n / 1000)}k`;
  return n.toLocaleString("en-US");
}

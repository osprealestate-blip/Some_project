import { unstable_cache } from "next/cache";
import { hasDatabase, query } from "@/lib/db";

/** The one "data up to" date shown in the footer: the newest record in the figures (community_summary.period_end),
 *  the same date the homepage and community pages show. A small table, so this is cheap; cached for an hour. */
export const getDataDate = unstable_cache(async (): Promise<string | null> => {
  if (!hasDatabase()) return null;
  try {
    const rows = await query<{ d: string | null }>("select max(period_end)::text as d from community_summary");
    return rows[0]?.d ?? null;
  } catch {
    return null;
  }
}, ["data-date-v1"], { revalidate: 3600 });

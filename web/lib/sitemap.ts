/** Sitemap contents. Buildings come from the database (the same visibility rule as the building pages). */
import type { MetadataRoute } from "next";
import { LAUNCH_CODES } from "./communities";
import { query } from "./db";
import { masterSlug } from "./masterCommunities";
import { MIN_CONFIDENCE } from "./queries";

/** Pages that do not depend on the database. Search, compare and saved buildings are left out on purpose. */
export const STATIC_PATHS = ["/", "/map", "/communities", "/buildings", "/tools", "/tools/fair-price", "/tools/rent-increase", "/buy", "/off-plan", "/invest", "/market-context", "/own", "/rent", "/how-it-works", "/contact", "/privacy"];

export function sitemapEntries(base: string, buildingSlugs: string[], communityCodes: readonly string[] = LAUNCH_CODES, clusterSlugs: string[] = [], developerSlugs: string[] = []): MetadataRoute.Sitemap {
  const paths = [...STATIC_PATHS, ...communityCodes.map((c) => `/community/${c}`), ...buildingSlugs.map((s) => `/building/${s}`), ...clusterSlugs.map((s) => `/villas/${s}`), ...(developerSlugs.length ? ["/developers", ...developerSlugs.map((s) => `/developer/${s}`)] : [])];
  return paths.map((p) => ({ url: `${base}${p === "/" ? "" : p}` || base }));
}

/** A page for every master community that has a visible building. Empty where the column is not loaded. */
export async function masterCommunitySlugs(): Promise<string[]> {
  const rows = await query<{ name: string }>("select distinct master_community as name from buildings where master_community is not null and match_confidence >= $1", [MIN_CONFIDENCE]);
  return rows.map((r) => masterSlug(r.name)).sort();
}

/** Communities that have at least one building shown on the site, so every community page in the sitemap has content. */
export async function visibleCommunityCodes(): Promise<string[]> {
  const rows = await query<{ dm_code: string }>(
    "select c.dm_code from communities c where exists (select 1 from buildings b where b.community_id = c.id and b.match_confidence >= $1) order by c.dm_code", [MIN_CONFIDENCE]);
  return rows.map((r) => r.dm_code);
}

export async function visibleBuildingSlugs(): Promise<string[]> {
  const rows = await query<{ slug: string }>("select slug from buildings where match_confidence >= $1 order by slug limit 49000", [MIN_CONFIDENCE]);
  return rows.map((r) => r.slug);
}

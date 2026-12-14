/** Server-side database access. DATABASE_URL is read from the environment (see web/.env.example).
 *  Pages call `hasDatabase()` first and show a "data not loaded" note when it is missing. */
import { Pool } from "pg";
import { poolConfig } from "@/lib/dbConfig";
import { makeQueryCache } from "@/lib/queryCache";
import { tidyName } from "@/lib/tidyName";

declare global {
  var __dpiPool: Pool | undefined;
}

export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL;
}

function pool(): Pool {
  if (!globalThis.__dpiPool) {
    // Works with a direct connection and Supabase's transaction pooler (6543): see lib/dbConfig.ts.
    globalThis.__dpiPool = new Pool(poolConfig(process.env.DATABASE_URL ?? "", !!process.env.VERCEL));
  }
  return globalThis.__dpiPool;
}

/** The public database only changes when a new load is pushed, so identical read queries are reused for a few minutes
 *  (DB_CACHE_SECONDS, default 300; 0 turns it off). The web role is read-only, so nothing here can go stale from our own writes. */
const cacheSeconds = Number(process.env.DB_CACHE_SECONDS ?? 300);
const cache = makeQueryCache(Number.isFinite(cacheSeconds) ? cacheSeconds * 1000 : 300_000, 400);

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const rows = await cache.get(`${sql}\u0000${JSON.stringify(params)}`, async () => (await pool().query(sql, params)).rows as T[]);
  return rows.map(tidyBuildingName);
}

/** A building's stored name can be a URL slug ("springs-phase-2"), shouted, or title-cased initials ("Tfg", "Wharf Ii").
 *  It is tidied here, once, for every page, search and map list. The stored name and the page URL are not changed. */
function tidyBuildingName<T>(row: T): T {
  const r = row as Record<string, unknown>;
  if (!r || typeof r !== "object") return row;
  let out: Record<string, unknown> | null = null;
  if (typeof r.name_en === "string") { const n = tidyName(r.name_en); if (n !== r.name_en) out = { ...r, name_en: n }; }
  if (r.kind === "building" && typeof r.name === "string") { const n = tidyName(r.name); if (n !== r.name) out = { ...(out ?? r), name: n }; }
  return (out ?? row) as T;
}

export async function one<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(sql, params))[0] ?? null;
}

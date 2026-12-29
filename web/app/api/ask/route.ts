import { NextResponse } from "next/server";
import { parseConditions } from "@/lib/askFilter";
import { plan, type AskDeps, type AskResult } from "@/lib/askPlan";
import { matchingBuildings } from "@/lib/askQueries";
import { allow } from "@/lib/chat/rateLimit";
import { hasDatabase } from "@/lib/db";
import { buildingGrossYield } from "@/lib/grossYield";
import { masterIndex } from "@/lib/masterQueries";
import { makeQueryCache } from "@/lib/queryCache";
import { buildingBySlug, buildingServiceCharge, buildingSummaries, search } from "@/lib/queries";

export const dynamic = "force-dynamic";

const MAX_Q = 200;
const PER_VISITOR = { perMinute: 15, perDay: 200 };
const cache = makeQueryCache(10 * 60 * 1000, 4);

const deps: AskDeps = {
  index: () => cache.get("index", () => masterIndex()),
  findBuildings: async (name) => (await search(name.slice(0, 60))).filter((h) => h.kind === "building").map((h) => ({ slug: h.slug, name: h.name, community: h.community })),
  building: async (slug) => {
    const b = await buildingBySlug(slug);
    if (!b) return null;
    const rows = await buildingSummaries(b.id);
    const all = rows.find((r) => r.rooms === -1);
    return {
      slug: b.slug, name: b.name_en, community: b.master_community ?? b.community,
      placed: b.lng != null && b.lat != null, approx: !!b.geom_source && ["plot", "project", "site"].includes(b.geom_source),
      psf: all?.sale_median_psf_12m ?? null, sales: all?.sale_count_12m ?? 0, rent: all?.rent_median_12m ?? null,
      rentCount: all?.rent_count_12m ?? 0, yield: buildingGrossYield(rows), periodEnd: all?.period_end ?? null,
    };
  },
  charge: async (slug) => {
    const b = await buildingBySlug(slug);
    return b ? buildingServiceCharge(b.id) : null;
  },
  matches: async (f) => matchingBuildings(parseConditions(f)!),
};

/** One question from the map's ask box. Nothing typed is stored or logged. */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const gate = allow(`ask:${ip}`, PER_VISITOR);
  if (!gate.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(gate.retryAfterSec) } });
  let q = "", open: string | null = null;
  try {
    const body = (await req.json()) as { q?: unknown; building?: unknown };
    q = typeof body.q === "string" ? body.q.trim().slice(0, MAX_Q) : "";
    open = typeof body.building === "string" && /^[a-z0-9-]{1,200}$/.test(body.building) ? body.building : null;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (q.length < 2) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  if (!hasDatabase()) return NextResponse.json({ error: "no_data" }, { status: 503 });
  try {
    const result: AskResult = await plan(q, open, deps);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
